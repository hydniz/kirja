import type { Step } from '@kirja/contracts';
import {
  formatDuration,
  ingredientLines,
  showTemperature,
  splitStep,
  timeSplit,
} from '@kirja/core';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { amountOf } from './IngredientList';
import type { PrintProps } from './print';

const css = `
#print { display: none; }
@media print {
  @page { margin: 16mm; }
  html, body { height: auto; overflow: visible; background: #fff; color-scheme: light; }
  body > *:not(#print) { display: none !important; }
  #print { display: block; color: #1F1B16; font: 11pt/1.45 AtkinsonHyperlegibleNext_400Regular, sans-serif; }
  #print h1, #print h2 { font-family: Newsreader_500Medium, serif; font-weight: normal; break-after: avoid; }
  #print h1 { font-size: 24pt; line-height: 1.15; margin: 0 0 4pt; }
  #print h2 { font-size: 15pt; margin: 14pt 0 4pt; }
  #print h3 { font-size: 11pt; margin: 8pt 0 2pt; break-after: avoid; }
  #print p { margin: 0 0 6pt; white-space: pre-line; }
  #print .quiet { color: #6B6258; }
  #print table { border-collapse: collapse; width: 100%; }
  #print tr { break-inside: avoid; }
  #print td { border-bottom: 0.5pt solid #E4DCCF; padding: 2.5pt 0; vertical-align: top; }
  #print td:first-child { width: 30mm; padding-right: 4mm; font-variant-numeric: tabular-nums; }
  #print ol { margin: 0; padding-left: 7mm; }
  #print li { break-inside: avoid; margin-bottom: 6pt; }
}`;

/** The recipe as plain text for paper, with the amounts as shown. Also behind the browser's own command. */
export function RecipePrint(props: PrintProps) {
  return useIsFocused() ? createPortal(<Page {...props} />, document.body) : null;
}

function Page({ content, source, servings, options, ovenMode }: PrintProps) {
  const { t, i18n } = useTranslation();
  const { total, work, wait } = timeSplit(content);
  const lines = ingredientLines(content);
  const minutes = (value: number) => formatDuration(value * 60, i18n.language);

  // Browsers propose the title of the page as the name of a PDF.
  useEffect(() => {
    let title = document.title;
    const before = () => {
      title = document.title;
      document.title = content.title;
    };
    const after = () => {
      document.title = title;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [content.title]);

  const textOf = (step: Step) =>
    splitStep(step, lines)
      .map((part) => {
        if (part.kind !== 'temperature') return part.text;
        const shown = showTemperature(part.temperature, options.system, ovenMode);
        if (!shown.original) return part.text;
        const mode = shown.ovenMode ? ` ${t(`oven.${shown.ovenMode}`)}` : '';
        return `${shown.value} °${shown.unit}${mode}`;
      })
      .join('');

  const facts = [
    servings,
    total === null ? null : minutes(total),
    work === null || wait === null ? null : `${t('recipe.work')} ${minutes(work)}`,
    work === null || wait === null ? null : `${t('recipe.wait')} ${minutes(wait)}`,
  ];
  return (
    <div id="print" lang={content.language} aria-hidden>
      <style>{css}</style>
      <h1>{content.title}</h1>
      <p className="quiet">{facts.filter(Boolean).join(', ')}</p>
      {content.description ? <p>{content.description}</p> : null}
      <h2>{t('recipe.ingredients')}</h2>
      {content.ingredientGroups.map((group, index) => (
        <section key={index}>
          {group.name ? <h3>{group.name}</h3> : null}
          <table>
            <tbody>
              {group.items.map((line) => {
                const details = [line.preparation, line.note].filter(Boolean).join(', ');
                return (
                  <tr key={line.id}>
                    <td>{amountOf(line, options).text}</td>
                    <td>
                      {line.displayName}
                      <span className="quiet">
                        {details ? `, ${details}` : ''}
                        {line.optional ? ` (${t('recipe.optional')})` : ''}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
      <h2>{t('recipe.steps')}</h2>
      <ol>
        {content.steps.map((step) => (
          <li key={step.id}>{textOf(step)}</li>
        ))}
      </ol>
      {content.notes ? (
        <>
          <h2>{t('recipe.notes')}</h2>
          <p>{content.notes}</p>
        </>
      ) : null}
      {source.attribution || source.url ? (
        <p className="quiet">{[source.attribution, source.url].filter(Boolean).join(', ')}</p>
      ) : null}
    </div>
  );
}
