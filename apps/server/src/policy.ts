import { entityByKey, entityKeys, type EntityKey } from '@kirja/contracts';
import { and, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Db, Tx } from './db/database';
import { tableFor, type Condition } from './db/entity-tables';
import { householdMembers, libraries, media, recipes, tasters } from './db/schema';
import { ApiError } from './errors';

/**
 * The only place that decides who may see or change what. Routes, sync and media all ask here.
 */
export interface Access {
  userId: string;
  roles: ReadonlyMap<string, 'owner' | 'member'>;
  /** Set for keys that are limited to some of the libraries the person sees. */
  libraryIds?: readonly string[];
}

type AnyRow = Record<string, unknown>;

export async function loadAccess(db: Db | Tx, userId: string): Promise<Access> {
  const rows = await db
    .select({ householdId: householdMembers.householdId, role: householdMembers.role })
    .from(householdMembers)
    .where(and(eq(householdMembers.userId, userId), isNull(householdMembers.deletedAt)));
  return {
    userId,
    roles: new Map(rows.map((row) => [row.householdId as string, row.role as 'owner' | 'member'])),
  };
}

export const isMember = (access: Access, householdId: unknown) =>
  typeof householdId === 'string' && access.roles.has(householdId);

export function requireOwner(access: Access, householdId: string): void {
  if (access.roles.get(householdId) !== 'owner') {
    throw new ApiError('forbidden', 'Only owners of the household may do this');
  }
}

/* Reading */

const nothing = sql`false`;

function inHouseholds(column: SQL | Parameters<typeof eq>[0], access: Access): SQL {
  const ids = [...access.roles.keys()];
  return ids.length > 0 ? inArray(column as Parameters<typeof eq>[0], ids) : nothing;
}

function visibleLibraries(access: Access): SQL {
  const all = or(
    eq(libraries.kind, 'collection'),
    and(eq(libraries.kind, 'personal'), eq(libraries.ownerUserId, access.userId)),
    and(eq(libraries.kind, 'household'), inHouseholds(libraries.householdId, access)),
  )!;
  return access.libraryIds ? and(all, inArray(libraries.id, [...access.libraryIds]))! : all;
}

function visibleRecipeIds(access: Access): SQL {
  return sql`(select ${recipes.id} from ${recipes} inner join ${libraries} on ${libraries.id} = ${recipes.libraryId} where ${visibleLibraries(access)})`;
}

/** Condition that limits a query on a synced table to rows the user may see. */
export function visibleRows(key: EntityKey, access: Access): Condition {
  const table = tableFor(key);
  switch (entityByKey(key).scope) {
    case 'user':
      return eq(table.userId!, access.userId);
    case 'household':
      return inHouseholds(key === 'households' ? table.id! : table.householdId!, access);
    case 'library':
      return visibleLibraries(access);
    case 'recipe':
      return sql`${key === 'recipes' ? table.id! : table.recipeId!} in ${visibleRecipeIds(access)}`;
    case 'media':
      return or(
        eq(media.ownerUserId, access.userId),
        sql`${media.recipeId} in ${visibleRecipeIds(access)}`,
      );
    case 'category':
      return or(isNull(table.householdId!), inHouseholds(table.householdId!, access));
  }
}

export async function canSee(db: Db | Tx, access: Access, key: EntityKey, id: string) {
  const table = tableFor(key);
  const [row] = await db
    .select({ id: table.id! })
    .from(table)
    .where(and(eq(table.id!, id), visibleRows(key, access)));
  return row !== undefined;
}

/* Writing */

const deny = (message: string) => new ApiError('forbidden', message);

async function requireWritableLibrary(tx: Tx, access: Access, libraryId: unknown) {
  const [library] = await tx
    .select({
      kind: libraries.kind,
      ownerUserId: libraries.ownerUserId,
      householdId: libraries.householdId,
    })
    .from(libraries)
    .where(and(eq(libraries.id, String(libraryId)), isNull(libraries.deletedAt)));
  if (!library || !mayWriteLibrary(access, library)) throw deny('Library is not writable');
}

function mayWriteLibrary(access: Access, library: AnyRow): boolean {
  if (library.kind === 'personal') {
    return library.ownerUserId === access.userId && library.householdId === null;
  }
  if (library.kind === 'household') {
    return isMember(access, library.householdId) && library.ownerUserId === null;
  }
  return false;
}

/** Whether someone may edit a recipe that still exists. */
export async function mayWriteRecipe(
  db: Db | Tx,
  access: Access,
  recipeId: string,
): Promise<boolean> {
  const [library] = await db
    .select({
      kind: libraries.kind,
      ownerUserId: libraries.ownerUserId,
      householdId: libraries.householdId,
    })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(and(eq(recipes.id, recipeId), isNull(recipes.deletedAt), isNull(libraries.deletedAt)));
  return library !== undefined && mayWriteLibrary(access, library);
}

async function requireWritableRecipe(tx: Tx, access: Access, recipeId: unknown) {
  const [recipe] = await tx
    .select({ libraryId: recipes.libraryId })
    .from(recipes)
    .where(eq(recipes.id, String(recipeId)));
  if (!recipe) throw deny('Recipe does not exist');
  await requireWritableLibrary(tx, access, recipe.libraryId);
}

/** Fields that decide about access or authorship and never change after the first write. */
const fixedFields = [
  'userId',
  'householdId',
  'recipeId',
  'ownerUserId',
  'kind',
  'createdByUserId',
  'versionId',
  'variantId',
  'sessionId',
] as const;
/** Plan entries may switch to another dish, and their recipe decides about nothing. */
const fixedExceptions: Partial<Record<EntityKey, readonly string[]>> = {
  mealPlanEntries: ['recipeId', 'variantId', 'versionId'],
  timers: ['recipeId', 'sessionId'],
  recipeMedia: ['variantId', 'versionId'],
};

/** Throws unless the user may replace `current` (null for a new row) with `next`. */
export async function requireWrite(
  tx: Tx,
  access: Access,
  key: EntityKey,
  current: AnyRow | null,
  next: AnyRow,
): Promise<void> {
  const entity = entityByKey(key);
  if (entity.serverManaged) throw deny('Only the server writes this table');
  if (current) {
    const exceptions = fixedExceptions[key] ?? [];
    for (const field of fixedFields) {
      // A photo can be taken first and find its recipe later.
      if (key === 'media' && field === 'recipeId' && current.recipeId === null) continue;
      if (field in entity.fields && !exceptions.includes(field) && current[field] !== next[field]) {
        throw deny(`${field} cannot change`);
      }
    }
  } else if ('createdByUserId' in entity.fields && next.createdByUserId !== access.userId) {
    throw deny('createdByUserId must be the user who writes');
  }

  switch (entity.scope) {
    case 'user':
      if (next.userId !== access.userId) throw deny('Belongs to someone else');
      if (key === 'userSettings' && next.id !== access.userId) throw deny('Wrong id');
      if ((key === 'bookmarks' || key === 'cookDrafts') && !current) {
        if (!(await canSee(tx, access, 'recipes', String(next.recipeId)))) {
          throw deny('Recipe is not visible');
        }
      }
      return;

    case 'household':
      if (key === 'households') {
        if (!current) throw deny('Households are created through their own route');
        requireOwner(access, String(next.id));
        if (next.deletedAt !== null) throw deny('Households are not deleted through sync');
        return;
      }
      if (!isMember(access, next.householdId)) throw deny('Not a member of this household');
      if (key === 'mealWishes' && !current) {
        if (next.userId !== access.userId) throw deny('Nobody wishes for someone else');
        if (!(await canSee(tx, access, 'recipes', String(next.recipeId)))) {
          throw deny('Recipe is not visible');
        }
      }
      return;

    case 'library':
      if (!mayWriteLibrary(access, next)) throw deny('Library is not writable');
      return;

    case 'category':
      if (!isMember(access, next.householdId)) throw deny('Built-in categories are read-only');
      return;

    case 'media':
      if (next.ownerUserId !== access.userId) throw deny('Belongs to someone else');
      if (next.recipeId !== null) await requireWritableRecipe(tx, access, next.recipeId);
      if (!current && next.copiedFromMediaId !== null) {
        if (!(await canSee(tx, access, 'media', String(next.copiedFromMediaId)))) {
          throw deny('Copied photo is not visible');
        }
      }
      return;

    case 'recipe':
      if (key === 'recipes') {
        if (current) await requireWritableLibrary(tx, access, current.libraryId);
        await requireWritableLibrary(tx, access, next.libraryId);
        return;
      }
      await requireWritableRecipe(tx, access, next.recipeId);
      if (key === 'cookSessions' && next.userId !== access.userId) {
        throw deny('Cook logs are written by the cook');
      }
      if (key === 'tasterFeedback') await requireOwnTaster(tx, access, next.tasterId);
  }
}

async function requireOwnTaster(tx: Tx, access: Access, tasterId: unknown) {
  const [taster] = await tx
    .select({ householdId: tasters.householdId })
    .from(tasters)
    .where(eq(tasters.id, String(tasterId)));
  if (!taster || !isMember(access, taster.householdId)) throw deny('Unknown taster');
}

/** Ids of everyone who may see a library. Null means every user of the server. */
export async function audienceOf(tx: Tx, libraryId: string): Promise<Set<string> | null> {
  const [library] = await tx
    .select({
      kind: libraries.kind,
      ownerUserId: libraries.ownerUserId,
      householdId: libraries.householdId,
    })
    .from(libraries)
    .where(eq(libraries.id, libraryId));
  if (!library) return new Set();
  if (library.kind === 'collection') return null;
  if (library.kind === 'personal') return new Set([String(library.ownerUserId)]);
  const members = await tx
    .select({ userId: householdMembers.userId })
    .from(householdMembers)
    .where(
      and(
        eq(householdMembers.householdId, String(library.householdId)),
        isNull(householdMembers.deletedAt),
      ),
    );
  return new Set(members.map((member) => String(member.userId)));
}

export const recipeTreeKeys = entityKeys.filter(
  (key) => key !== 'recipes' && ['recipe', 'media'].includes(entityByKey(key).scope),
);
