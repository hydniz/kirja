import type { RowOf } from '@kirja/contracts';
import { publicApi, REQUESTS_PER_MINUTE } from '@kirja/contracts/public-api';
import { addDays, bySlot, containsWords, dayOf, facets, normalize } from '@kirja/core';
import { and, eq, gt, gte, inArray, isNotNull, lte } from 'drizzle-orm';
import type { Hono } from 'hono';
import {
  householdMembers,
  ingredients,
  media,
  mealPlanEntries,
  pantryItems,
  recipeMedia,
  recipes,
  users,
  userSettings,
} from '../db/schema';
import { ApiError, errorJson } from '../errors';
import { loadPhoto } from '../media/load-photo';
import { visibleRows } from '../policy';
import { listCookLog } from '../public-api/cook-log';
import { docsPage } from '../public-api/docs-page';
import { KeyCheck } from '../public-api/keys';
import { publicOpenApi } from '../public-api/openapi';
import { findRecipes, listVersions, readRecipe } from '../public-api/recipes';
import { createPublicRouter, invalid } from '../public-api/router';
import {
  householdRows,
  isoOf,
  isoOrNull,
  pageOf,
  requireRecipe,
  rowsOf,
  whole,
} from '../public-api/rows';
import { listShoppingLists, readShoppingList } from '../public-api/shopping';
import { webFonts } from '../share/fonts';
import type { RouteDeps } from './deps';

const MAX_PLAN_DAYS = 366;
const kindOrder = { personal: 0, household: 1, collection: 2 };

/** What other programs read with a key. It knows no sessions, and keys work nowhere else. */
export function publicApiRoutes(
  app: Hono,
  { db, config, storage }: RouteDeps,
  serverVersion: string,
) {
  const handle = createPublicRouter(app, new KeyCheck({ db, config }, REQUESTS_PER_MINUTE));
  const address = config.PUBLIC_URL.replace(/\/$/, '');

  handle(publicApi.key, ({ access: { key } }) => ({
    data: {
      name: key.name,
      permissions: key.permissions,
      householdIds: key.householdIds,
      libraryIds: key.libraryIds,
      expiresAt: isoOrNull(key.expiresAt),
      createdAt: isoOf(key.createdAt),
    },
  }));

  handle(publicApi.profile, async ({ access: { key } }) => {
    const [user] = await db.select().from(users).where(eq(users.id, key.userId));
    const [settings] = await rowsOf(db, 'userSettings', eq(userSettings.userId, key.userId));
    return {
      data: {
        id: key.userId,
        name: user!.displayName,
        email: user!.email,
        languages: settings?.recipeLanguages ?? [],
        units: settings?.units ?? 'metric',
        currency: settings?.currency ?? null,
      },
    };
  });

  handle(publicApi.households, async ({ access }) => {
    const households = await householdRows(db, access, 'households', undefined);
    const members = await rowsOf(
      db,
      'householdMembers',
      inArray(
        householdMembers.householdId,
        households.map(({ id }) => id),
      ),
    );
    return whole(
      households.sort(oldestFirst).map(({ id, name }) => ({
        id,
        name,
        members: members
          .filter(({ householdId }) => householdId === id)
          .sort(oldestFirst)
          .map(({ userId, displayName, role }) => ({ userId, name: displayName, role })),
      })),
    );
  });

  handle(publicApi.tasters, async ({ access, query }) => {
    const rows = await householdRows(db, access, 'tasters', query.householdId);
    return whole(
      rows.sort(oldestFirst).map((taster) => ({
        id: taster.id,
        householdId: taster.householdId,
        name: taster.name,
        userId: taster.linkedUserId,
        preferences: taster.preferencesText,
        diets: taster.dietTags,
        avoids: taster.avoidIngredients,
      })),
    );
  });

  handle(publicApi.libraries, async ({ access }) => {
    const rows = await rowsOf(db, 'libraries', visibleRows('libraries', access.libraries));
    return whole(
      rows
        .sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.sortOrder - b.sortOrder)
        .map(({ id, name, kind, householdId, archivedAt }) => ({
          id,
          name,
          kind,
          householdId,
          isArchived: archivedAt !== null,
        })),
    );
  });

  handle(publicApi.categories, async ({ access }) => {
    const rows = await rowsOf(db, 'categories', visibleRows('categories', access.households));
    return whole(
      rows
        .sort(
          (a, b) => facets.indexOf(a.facet) - facets.indexOf(b.facet) || a.sortOrder - b.sortOrder,
        )
        .map(({ id, facet, names, householdId }) => ({ id, group: facet, names, householdId })),
    );
  });

  handle(publicApi.recipes, ({ access, query }) => findRecipes(db, access, query));

  handle(publicApi.recipe, async ({ access, params, query }) => {
    await requireRecipe(db, access, params.id);
    return { data: await readRecipe(db, access, params.id, query) };
  });

  handle(publicApi.recipeVersions, async ({ access, params }) => {
    await requireRecipe(db, access, params.id);
    return whole(await listVersions(db, params.id));
  });

  handle(publicApi.recipePhotos, async ({ access, params }) => {
    await requireRecipe(db, access, params.id);
    const [recipe] = await rowsOf(db, 'recipes', eq(recipes.id, params.id));
    const links = await rowsOf(db, 'recipeMedia', eq(recipeMedia.recipeId, params.id));
    // Photos a device has not uploaded yet cannot be loaded.
    const photos = new Map(
      (await rowsOf(db, 'media', eq(media.recipeId, params.id), isNotNull(media.uploadedAt))).map(
        (photo) => [photo.id, photo],
      ),
    );
    return whole(
      links
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt)
        .flatMap(({ mediaId, role, caption }) => {
          const photo = photos.get(mediaId);
          if (!photo) return [];
          return [
            {
              id: photo.id,
              kind: role === 'gallery' ? ('gallery' as const) : ('page' as const),
              isCover: photo.id === recipe?.coverMediaId,
              caption,
              width: photo.width,
              height: photo.height,
              takenAt: isoOrNull(photo.takenAt),
            },
          ];
        }),
    );
  });

  handle(publicApi.photo, async ({ c, access, params, query }) => {
    const missing = new ApiError('not_found', 'No such photo');
    const [photo] = await rowsOf(db, 'media', eq(media.id, params.id));
    if (!photo?.recipeId) throw missing;
    await requireRecipe(db, access, photo.recipeId).catch(() => {
      throw missing;
    });
    const webp = c.req.header('Accept')?.includes('image/webp') ?? false;
    const name = `${query.size}.${webp ? 'webp' : 'jpg'}`;
    const data = await loadPhoto(db, storage, photo.id, name);
    if (!data) throw missing;
    return c.body(new Uint8Array(data), 200, {
      'Content-Type': webp ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'private, max-age=31536000, immutable',
      Vary: 'Accept, Authorization',
    });
  });

  handle(publicApi.cookLog, ({ access, query }) => listCookLog(db, access, query));

  handle(publicApi.mealPlan, async ({ access, query }) => {
    const from = query.from ?? (query.to ? addDays(query.to, -6) : dayOf(Date.now()));
    const to = query.to ?? addDays(from, 6);
    if (to < from || to > addDays(from, MAX_PLAN_DAYS - 1)) throw invalid('from', 'to');
    const rows = await householdRows(
      db,
      access,
      'mealPlanEntries',
      query.householdId,
      gte(mealPlanEntries.date, from),
      lte(mealPlanEntries.date, to),
    );
    return whole(
      rows
        .sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b))
        .map((entry) => ({
          id: entry.id,
          householdId: entry.householdId,
          date: entry.date,
          meal: entry.slot,
          recipeId: entry.recipeId,
          recipeTitle: entry.recipeTitle,
          variantId: entry.variantId,
          servings: entry.servings,
          tasterIds: entry.tasterIds,
          note: entry.note,
          isLeftovers: entry.isLeftoverMeal,
        })),
    );
  });

  handle(publicApi.mealWishes, async ({ access, query }) => {
    const rows = await householdRows(db, access, 'mealWishes', query.householdId);
    return whole(
      rows.sort(oldestFirst).map(({ id, householdId, userId, recipeId, recipeTitle, ...row }) => ({
        ...{ id, householdId, userId, recipeId, recipeTitle },
        createdAt: isoOf(row.createdAt),
      })),
    );
  });

  handle(publicApi.shoppingLists, async ({ access, query }) =>
    whole(await listShoppingLists(db, access, query)),
  );
  handle(publicApi.shoppingList, async ({ access, params, query }) => ({
    data: await readShoppingList(db, access, params.id, query),
  }));

  handle(publicApi.stores, async ({ access, query }) => {
    const rows = await householdRows(db, access, 'stores', query.householdId);
    return whole(
      rows.sort(oldestFirst).map(({ id, householdId, name, aisleOrder }) => ({
        ...{ id, householdId, name },
        aisles: aisleOrder,
      })),
    );
  });

  handle(publicApi.pantry, async ({ access, query }) => {
    const rows = await householdRows(
      db,
      access,
      'pantryItems',
      query.householdId,
      query.place ? eq(pantryItems.location, query.place) : undefined,
      query.bestBeforeUntil ? lte(pantryItems.expiresOn, query.bestBeforeUntil) : undefined,
    );
    const noDate = '9999-12-31';
    return whole(
      rows
        .sort(
          (a, b) =>
            (a.expiresOn ?? noDate).localeCompare(b.expiresOn ?? noDate) ||
            a.text.localeCompare(b.text),
        )
        .map((item) => ({
          id: item.id,
          householdId: item.householdId,
          name: item.text,
          quantity: item.quantity,
          unit: item.unit,
          place: item.location,
          bestBefore: item.expiresOn,
          isBestBeforeGuessed: item.expiresIsGuess ?? false,
          openedOn: item.openedOn,
          ingredientId: item.ingredientId,
          updatedAt: isoOf(item.updatedAt),
        })),
    );
  });

  handle(publicApi.ingredients, async ({ access, query }) => {
    const { search, limit } = query;
    const rows = await householdRows(
      db,
      access,
      'ingredients',
      query.householdId,
      and(
        query.staples === 'yes' ? isNotNull(ingredients.staple) : undefined,
        query.cursor ? gt(ingredients.id, query.cursor) : undefined,
      ),
    );
    const matching = rows
      .filter(
        ({ names: { de, en, aliases } }) =>
          !search ||
          [de, en, ...aliases].some((name) => name && containsWords(normalize(name), search)),
      )
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    const { page, nextCursor } = pageOf(matching, limit, ({ id }) => id);
    return { data: page.map(ingredientOf), nextCursor };
  });

  const document = publicOpenApi(serverVersion, address);
  app.get('/api/v1/openapi.json', (c) => c.json(document));
  app.all('/api/v1/*', (c) =>
    errorJson(c, 'not_found', 'No such address. The API only answers GET requests so far'),
  );

  const fonts = webFonts(config.WEB_ROOT);
  app.get('/api/docs', async (c) => {
    const asked = c.req.query('lang') ?? c.req.header('Accept-Language') ?? '';
    const language = asked.toLowerCase().startsWith('de') ? 'de' : 'en';
    c.header('Cache-Control', 'no-cache');
    c.header('Vary', 'Accept-Language');
    return c.html(docsPage(language, address, await fonts));
  });
}

const oldestFirst = (a: { createdAt: number }, b: { createdAt: number }) =>
  a.createdAt - b.createdAt;

function ingredientOf({ price, energy, ...row }: RowOf<'ingredients'>) {
  return {
    id: row.id,
    householdId: row.householdId,
    names: { de: row.names.de, en: row.names.en, others: row.names.aliases },
    aisle: row.aisle,
    contains: row.flags,
    gramsPerMilliliter: row.densityGPerMl,
    gramsPerPiece: row.pieceWeightG,
    price,
    energy: energy && {
      kcal: energy.kcal,
      per: energy.per,
      proteinG: energy.nutrients?.proteinG ?? null,
      carbsG: energy.nutrients?.carbsG ?? null,
      fatG: energy.nutrients?.fatG ?? null,
      isEstimate: energy.isEstimate,
    },
    staple: row.staple,
    barcodes: (row.packages ?? []).map(({ code }) => code),
    updatedAt: isoOf(row.updatedAt),
  };
}
