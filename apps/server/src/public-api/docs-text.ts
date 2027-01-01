import { unitCodes } from '@kirja/contracts';
import type { DocField, DocText } from '@kirja/contracts/public-api';
import { unitName } from '@kirja/core';

/** Words and lists that the page of the server and the files in docs/ share. */
export type DocLanguage = keyof DocText;

export const words = {
  en: {
    title: 'Kirja API',
    guide: 'Guide',
    reference: 'Reference',
    permission: 'Permission',
    anyKey: 'Every key may use this.',
    needs: 'Needs',
    parameters: 'Parameters',
    fields: 'Fields in data',
    example: 'Example',
    answer: 'Answer',
    picture: 'The answer is the picture, not JSON.',
    name: 'Name',
    type: 'Type',
    meaning: 'Meaning',
    inApp: 'In the app',
    unit: 'Unit',
    required: 'Required.',
    preset: 'Without it',
    oneOf: 'One of',
    seeUnits: 'See',
    or: 'or',
    units: 'Units',
  },
  de: {
    title: 'Kirja API',
    guide: 'Anleitung',
    reference: 'Alle Adressen',
    permission: 'Recht',
    anyKey: 'Das darf jeder Schlüssel.',
    needs: 'Braucht',
    parameters: 'Parameter',
    fields: 'Felder in data',
    example: 'Beispiel',
    answer: 'Antwort',
    picture: 'Die Antwort ist das Bild, kein JSON.',
    name: 'Name',
    type: 'Typ',
    meaning: 'Bedeutung',
    inApp: 'In der App',
    unit: 'Einheit',
    required: 'Pflicht.',
    preset: 'Ohne Angabe',
    oneOf: 'Eins von',
    seeUnits: 'Siehe',
    or: 'oder',
    units: 'Einheiten',
  },
} satisfies Record<DocLanguage, Record<string, string>>;

export const typeText = ({ type, isNullable }: DocField, language: DocLanguage) =>
  isNullable ? `${type} ${words[language].or} null` : type;

/** What a parameter or a field means, with its values. Code is in backticks. */
export function meaningText(
  field: DocField,
  language: DocLanguage,
  place: 'parameter' | 'field',
): string {
  const w = words[language];
  const isUnit = field.values.length === unitCodes.length;
  const parts = [`${field.text[language]}.`];
  if (isUnit) parts.push(`${w.seeUnits} [${w.units}](#units).`);
  else if (field.values.length > 0) {
    parts.push(`${w.oneOf} ${field.values.map((value) => `\`${value}\``).join(', ')}.`);
  }
  if (place === 'parameter') {
    if (field.preset !== null) parts.push(`${w.preset} \`${field.preset}\`.`);
    else if (field.isRequired) parts.push(w.required);
  }
  return parts.join(' ');
}

/** Codes of the units with their names, several pairs in a row to keep the table short. */
export const unitPairs = (language: DocLanguage): [string, string][] =>
  unitCodes.map((unit) => [unit, unitName(unit, 1, language)]);
