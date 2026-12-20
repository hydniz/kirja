const banned = /[\u2014\u2013\u00B7\u2192\u2190\u21D2\u2026]/u;
// Digits, # and * are part of the Emoji class, only characters drawn as pictures matter here.
const emoji = /\p{Extended_Pictographic}|[\u2605\u2606\u2713\u2714\u2717\u2718]/u;

/** Returns the first character that may not appear in text Kirja shows (spec 9.6). */
export function findBannedCharacter(text: string, { allowExclamation = false } = {}) {
  const match = banned.exec(text) ?? emoji.exec(text) ?? (allowExclamation ? null : /!/.exec(text));
  return match ? match[0] : null;
}

const labelKey = /(^|\.)(label|button|action|title|save|cancel|delete|back|close|add|edit)$/i;

export function isTooLongLabel(key: string, text: string): boolean {
  return labelKey.test(key) && text.length > 24;
}
