import { ingredientLines } from '@kirja/core';
import { describe, expect, test } from 'vitest';
import { applyChanges, currentText } from '@/features/ai/apply-changes';
import { fromImport, splitRecipeText, uncertainOf } from '@/features/imports/draft';
import { toContent } from '@/features/recipes/editor/draft';

let count = 0;
const newId = () => `id${++count}`;
const pasted = `Kartoffelsuppe
Schmeckt am zweiten Tag noch besser.
4 Portionen
Zutaten:
- 1 kg Kartoffeln
- 1 Zwiebel
- Salz
Für die Einlage:
2 Würstchen
Zubereitung
1. Kartoffeln schälen und würfeln.
2. 20 Minuten kochen.`;

describe('pasted text', () => {
  test('with headings is split into its parts', () => {
    const result = splitRecipeText(pasted, 'de');
    expect(result).toMatchObject({
      title: 'Kartoffelsuppe',
      description: 'Schmeckt am zweiten Tag noch besser.',
      servings: 4,
      ingredientGroups: [
        { name: '', lines: ['1 kg Kartoffeln', '1 Zwiebel', 'Salz'] },
        { name: 'Für die Einlage', lines: ['2 Würstchen'] },
      ],
      steps: ['Kartoffeln schälen und würfeln.', '20 Minuten kochen.'],
    });
    expect([...uncertainOf(result)].sort()).toEqual(['ingredients', 'steps']);
  });

  test('without headings goes by lines that start with an amount', () => {
    const result = splitRecipeText('Toast\n2 slices bread\nsome butter\nToast the bread.', 'en');
    expect(result.ingredientGroups).toEqual([
      { name: '', lines: ['2 slices bread', 'some butter'] },
    ]);
    expect(result.steps).toEqual(['Toast the bread.']);
  });

  test('becomes a recipe with amounts and timers, also when nothing was found', () => {
    const content = toContent(fromImport(splitRecipeText(pasted, 'de'), newId), newId);
    expect(ingredientLines(content)[0]).toMatchObject({ quantity: 1, unit: 'kg' });
    expect(content.steps[1]!.timers).toMatchObject([{ durationSec: 1200 }]);
    const empty = fromImport(splitRecipeText('Nur ein Titel', 'de'), newId);
    expect([empty.ingredients.length, empty.steps.length]).toEqual([1, 1]);
  });
});

describe('changes proposed for a recipe', () => {
  const content = toContent(fromImport(splitRecipeText(pasted, 'de'), newId), newId);
  const [potatoes, onion] = ingredientLines(content);
  const change = (
    target: 'ingredient' | 'step' | 'title' | 'notes',
    action: 'change' | 'add' | 'remove',
    targetId: string,
    text: string,
  ) => ({ target, action, targetId, text, reason: '' });

  test('are read the way someone would type them', () => {
    const next = applyChanges(
      content,
      [
        change('title', 'change', '', 'Vegane Suppe'),
        change('ingredient', 'change', potatoes!.id, '1,5 kg Süßkartoffeln, gewürfelt'),
        change('ingredient', 'remove', onion!.id, ''),
        change('ingredient', 'add', potatoes!.id, '200 ml Kokosmilch'),
        change('step', 'change', content.steps[1]!.id, '25 Minuten kochen.'),
        change('step', 'add', '', 'Pürieren.'),
      ],
      newId,
    );
    expect(next.title).toBe('Vegane Suppe');
    expect(ingredientLines(next).slice(0, 3)).toMatchObject([
      { id: potatoes!.id, quantity: 1.5, displayName: 'Süßkartoffeln', preparation: 'gewürfelt' },
      { quantity: 200, unit: 'ml', displayName: 'Kokosmilch' },
      { displayName: 'Salz' },
    ]);
    expect(next.steps.map((step) => step.text)).toEqual([
      'Kartoffeln schälen und würfeln.',
      '25 Minuten kochen.',
      'Pürieren.',
    ]);
    expect(next.steps[1]!.timers).toMatchObject([{ durationSec: 1500 }]);
  });

  test('show the line they replace and do nothing for unknown lines', () => {
    expect(currentText(content, change('ingredient', 'change', onion!.id, 'x'))).toBe('1 Zwiebel');
    const next = applyChanges(content, [change('step', 'remove', 'unknown', '')], newId);
    expect(next.steps).toHaveLength(2);
  });
});
