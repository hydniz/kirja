import type { Change, RecipeVersion } from '@kirja/contracts';
import { applyTranslation, diffContent } from '@kirja/core';
import type { RecipeData } from './queries';
import { contentOf } from './store';

type Texts = Pick<RecipeData, 'translations'>;

/** A version in the given language, or as it was written when there is no such translation. */
function inLanguage({ translations }: Texts, version: RecipeVersion, language: string) {
  const content = contentOf(version);
  const translation = translations.find(
    (row) => row.versionId === version.id && row.language === language,
  );
  return translation ? applyTranslation(content, translation) : content;
}

/**
 * What differs between two versions, in the first language of the reader that both exist in.
 * Otherwise in the language of the newer one, so that a language is not a change of every line.
 */
export function changesBetween(
  data: Texts,
  before: RecipeVersion,
  after: RecipeVersion,
  languages: readonly string[],
): { changes: Change[]; language: string } {
  const isIn = (version: RecipeVersion, language: string) =>
    version.language === language ||
    data.translations.some((row) => row.versionId === version.id && row.language === language);
  const language =
    languages.find((candidate) => isIn(before, candidate) && isIn(after, candidate)) ??
    after.language;
  return {
    changes: diffContent(inLanguage(data, before, language), inLanguage(data, after, language)),
    language,
  };
}
