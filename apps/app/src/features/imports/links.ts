/** Most web pages that can be handed over at once. */
export const MAX_LINKS = 20;

const isPage = (address: string) => {
  try {
    return new URL(address).hostname.includes('.');
  } catch {
    return false;
  }
};
/** A sentence around a link often leaves its punctuation behind. */
const trimmed = (address: string) => address.replace(/[.,;:!?)\]}>"']+$/, '');

/**
 * Finds web addresses in what someone typed, pasted or shared. Text around them is left out. Without
 * any `https://` every word has to be an address, so that a sentence is not taken for one.
 */
export function linksIn(text: string): string[] {
  const full = (text.match(/https?:\/\/[^\s<>"]+/gi) ?? []).map(trimmed).filter(isPage);
  if (full.length > 0) return [...new Set(full)];
  const words = text.split(/[\s,;]+/).filter(Boolean);
  const pages = words.map((word) => `https://${trimmed(word)}`);
  return pages.every(isPage) ? [...new Set(pages)] : [];
}
