import type { IngredientLine, OvenMode, Step } from '@kirja/contracts';
import { showTemperature, splitStep, spokenText, type UnitSystem } from '@kirja/core';
import type { TFunction } from 'i18next';

interface SpokenOptions {
  lines: readonly IngredientLine[];
  amountFor: (line: IngredientLine) => string;
  system: UnitSystem;
  ovenMode: OvenMode;
  language: string;
  t: TFunction;
}

/** The step as a voice should say it: with amounts, the own units and no abbreviations. */
export function spokenStep(step: Step, options: SpokenOptions): string {
  const { lines, amountFor, system, ovenMode, language, t } = options;
  const text = splitStep(step, lines)
    .map((part) => {
      if (part.kind === 'ingredient') {
        const line = lines.find(({ id }) => id === part.lineId);
        const amount = line ? amountFor(line) : '';
        return amount ? `${part.text}, ${amount},` : part.text;
      }
      if (part.kind !== 'temperature') return part.text;
      const shown = showTemperature(part.temperature, system, ovenMode);
      if (!shown.original) return part.text;
      const mode = shown.ovenMode ? ` ${t(`oven.${shown.ovenMode}`)}` : '';
      return `${shown.value} °${shown.unit}${mode}`;
    })
    .join('')
    .replace(/,\s*([.,;:])/g, '$1');
  return spokenText(text, language);
}
