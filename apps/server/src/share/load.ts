import {
  applyTranslation,
  countMissing,
  pickLanguage,
  shownVersion,
  type RecipeContent,
} from '@kirja/core';
import type { Entities, Row, Source } from '@kirja/contracts';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/database';
import {
  media,
  recipeMedia,
  recipes,
  recipeTranslations,
  recipeVariants,
  recipeVersions,
  variantTranslations,
} from '../db/schema';

/** Everything the public page shows, and nothing about the people who cook it. */
export interface SharedRecipe {
  content: RecipeContent;
  /** Null for the first variant, which has no name of its own. */
  variantName: string | null;
  isAi: boolean;
  source: Pick<Source, 'url' | 'attribution'>;
  photos: { id: string; caption: string | null; width: number; height: number }[];
  /** The page can be read in these, the original first. */
  languages: string[];
}

/** The app shows its own word for the first branch of a recipe. */
const FIRST_VARIANT = 'Original';

/** The best version of the shared variant as it is now, in the language the reader prefers. */
export async function loadSharedRecipe(
  db: Db,
  { recipeId, variantId }: { recipeId: string; variantId: string },
  preferred: readonly string[],
): Promise<SharedRecipe | null> {
  const [recipe] = await db
    .select({ coverMediaId: recipes.coverMediaId })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), isNull(recipes.deletedAt)));
  const [variant] = (await db
    .select()
    .from(recipeVariants)
    .where(eq(recipeVariants.id, variantId))) as unknown as Row<Entities['recipeVariants']>[];
  const versions = (await db
    .select()
    .from(recipeVersions)
    .where(
      and(eq(recipeVersions.variantId, variantId), isNull(recipeVersions.deletedAt)),
    )) as unknown as Row<Entities['recipeVersions']>[];
  const version = variant && shownVersion(variant, versions);
  if (!recipe || !version) return null;

  const translations = (
    (await db
      .select()
      .from(recipeTranslations)
      .where(
        and(eq(recipeTranslations.versionId, version.id), isNull(recipeTranslations.deletedAt)),
      )) as unknown as Row<Entities['recipeTranslations']>[]
  ).filter((translation) => countMissing(version, translation) === 0);
  const language = pickLanguage(
    version.language,
    translations.map((translation) => translation.language),
    preferred,
  );
  const translation =
    language === version.language
      ? undefined
      : translations.find((candidate) => candidate.language === language);
  const names = (await db
    .select()
    .from(variantTranslations)
    .where(
      and(eq(variantTranslations.variantId, variantId), isNull(variantTranslations.deletedAt)),
    )) as unknown as Row<Entities['variantTranslations']>[];
  const name = names.find((candidate) => candidate.language === language)?.name ?? variant.name;

  const photos = (await db
    .select({
      id: recipeMedia.mediaId,
      caption: recipeMedia.caption,
      width: media.width,
      height: media.height,
    })
    .from(recipeMedia)
    .innerJoin(media, eq(media.id, recipeMedia.mediaId))
    .where(
      and(
        eq(recipeMedia.recipeId, recipeId),
        eq(recipeMedia.role, 'gallery'),
        isNull(recipeMedia.deletedAt),
        eq(media.recipeId, recipeId),
        isNull(media.deletedAt),
        or(isNull(recipeMedia.variantId), eq(recipeMedia.variantId, variantId)),
      ),
    )
    .orderBy(asc(recipeMedia.sortOrder))) as SharedRecipe['photos'];
  const isCover = (photo: { id: string }) => photo.id === recipe.coverMediaId;

  return {
    content: translation ? applyTranslation(version, translation) : version,
    variantName: variant.name === FIRST_VARIANT ? null : name,
    isAi: [version.origin, translation?.origin].some((origin) => origin?.startsWith('ai')),
    source: { url: version.source.url, attribution: version.source.attribution },
    photos: [...photos.filter(isCover), ...photos.filter((photo) => !isCover(photo))],
    languages: [
      ...new Set([version.language, ...translations.map((candidate) => candidate.language)]),
    ],
  };
}
