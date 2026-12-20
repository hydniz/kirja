import type { IngredientLine, StepTimer, Temperature } from '@kirja/contracts';
import { parseIngredient, splitStep, UNSURE } from '@kirja/core';

export interface Span {
  text: string;
  /** Null for plain text. */
  kind: 'amount' | 'detail' | 'unsure' | 'token' | 'ingredient' | null;
}

/** Marks what the parser understood of an ingredient line. */
export function highlightIngredient(text: string, language: string): Span[] {
  if (text.trim() === '') return [{ text, kind: null }];
  const { name, confidence } = parseIngredient(text.trim(), language);
  if (confidence < UNSURE) return [{ text, kind: 'unsure' }];
  const start = text.indexOf(name);
  if (start < 0) return [{ text, kind: null }];
  const amount = text.slice(0, start).trimEnd();
  const spans: Span[] = [
    { text: amount, kind: 'amount' },
    { text: text.slice(amount.length, start), kind: null },
    { text: name, kind: null },
    { text: text.slice(start + name.length), kind: 'detail' },
  ];
  return spans.filter((span) => span.text !== '');
}

/** Marks times, temperatures and ingredients in a step. */
export function highlightStep(
  step: { text: string; timers: StepTimer[]; temperature: Temperature | null },
  lines: readonly Pick<IngredientLine, 'id' | 'displayName'>[],
): Span[] {
  return splitStep(step, lines).map(({ kind, text }) => ({
    text,
    kind:
      kind === 'text' ? null : kind === 'ingredient' ? ('ingredient' as const) : ('token' as const),
  }));
}
