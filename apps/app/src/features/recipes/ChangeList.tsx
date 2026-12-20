import type { Change, Pan, RecipeVersion } from '@kirja/contracts';
import {
  diffWords,
  formatAmount,
  formatDuration,
  formatNumber,
  type IngredientSnapshot,
  type StepSnapshot,
} from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Text } from '@/ui';
import { formatPan } from './PanSheet';

interface ChangeListProps {
  changes: readonly Change[];
  /** Language of the recipe, for units and numbers. */
  language: string;
}

const timeKeys = [
  ['prepMin', 'recipe.prep'],
  ['activeMin', 'recipe.active'],
  ['passiveMin', 'recipe.passive'],
  ['totalMin', 'edit.total'],
] as const;

/** What differs between two versions: old values struck through, new ones in bold. */
export function ChangeList({ changes, language }: ChangeListProps) {
  const { t, i18n } = useTranslation();
  // One ingredient can differ in several ways, it still takes one line.
  const shown = changes.filter(
    (change, index) =>
      change.target !== 'ingredient' ||
      changes.findIndex((c) => c.target === 'ingredient' && c.targetId === change.targetId) ===
        index,
  );
  return (
    <View style={styles.list}>
      {shown.map((change, index) => {
        const { target, kind } = change;
        if (target === 'ingredient') {
          return (
            <IngredientChange
              key={index}
              from={change.from as IngredientSnapshot | null}
              to={change.to as IngredientSnapshot | null}
              language={language}
            />
          );
        }
        if (target === 'step') {
          return (
            <StepChange
              key={index}
              kind={kind}
              field={change.field}
              from={change.from as StepSnapshot | null}
              to={change.to as StepSnapshot | null}
            />
          );
        }
        if (target === 'times') {
          const from = change.from as RecipeVersion['times'];
          const to = change.to as RecipeVersion['times'];
          const show = (value: number | null) =>
            value === null ? '' : formatDuration(value * 60, i18n.language);
          return timeKeys
            .filter(([key]) => from[key] !== to[key])
            .map(([key, label]) => (
              <Line key={key} label={t(label)} from={show(from[key])} to={show(to[key])} />
            ));
        }
        if (target === 'pan') {
          const show = (value: unknown) =>
            value ? formatPan(value as Pan, i18n.language) : t('pan.none');
          return (
            <Line
              key={index}
              label={t('pan.title')}
              from={show(change.from)}
              to={show(change.to)}
            />
          );
        }
        if (target === 'servings') {
          const show = (value: unknown) => {
            const { servings, yieldText } = value as Pick<RecipeVersion, 'servings' | 'yieldText'>;
            const amount = formatNumber(servings, i18n.language, true);
            return yieldText
              ? `${amount} ${yieldText}`
              : t('recipe.servings', { count: Math.ceil(servings), amount });
          };
          return (
            <Line
              key={index}
              label={t('edit.servings')}
              from={show(change.from)}
              to={show(change.to)}
            />
          );
        }
        return (
          <View key={index}>
            <Text variant="meta" color="inkMuted">
              {t(target === 'title' ? 'edit.title' : 'recipe.notes')}
            </Text>
            <WordChanges from={change.from as string} to={change.to as string} />
          </View>
        );
      })}
    </View>
  );
}

function Line({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <Text>
      {`${label} `}
      <OldNew from={from} to={to} />
    </Text>
  );
}

function OldNew({ from, to }: { from: string; to: string }) {
  if (from === to) return from;
  return (
    <>
      {from ? (
        <Text color="inkMuted" style={styles.old}>
          {from}
        </Text>
      ) : null}
      {from && to ? ' ' : null}
      {to ? <Text variant="bodyBold">{to}</Text> : null}
    </>
  );
}

const amountText = ({ quantity, unit }: IngredientSnapshot, language: string) =>
  quantity === null ? '' : formatAmount({ quantity, unit }, language);

function IngredientChange({
  from,
  to,
  language,
}: {
  from: IngredientSnapshot | null;
  to: IngredientSnapshot | null;
  language: string;
}) {
  const { t } = useTranslation();
  const whole = (line: IngredientSnapshot) =>
    [amountText(line, language), line.displayName, details(line)].filter(Boolean).join(' ');
  const details = (line: IngredientSnapshot) =>
    [line.preparation, line.note, line.optional ? t('recipe.optional') : null, line.group]
      .filter(Boolean)
      .join(', ');
  if (!from || !to) {
    const only = from ?? to!;
    return (
      <Text>
        <OldNew from={from ? whole(only) : ''} to={from ? '' : whole(only)} />
      </Text>
    );
  }
  const [a, b] = [amountText(from, language), amountText(to, language)];
  const [c, d] = [details(from), details(to)];
  return (
    <Text>
      <OldNew from={from.displayName} to={to.displayName} />
      {a || b ? ' ' : null}
      <OldNew from={a} to={b} />
      {c === d ? null : (
        <>
          {' '}
          <OldNew from={c} to={d} />
        </>
      )}
    </Text>
  );
}

function StepChange({
  kind,
  field,
  from,
  to,
}: {
  kind: Change['kind'];
  field: string | null;
  from: StepSnapshot | null;
  to: StepSnapshot | null;
}) {
  const { t } = useTranslation();
  const position = (step: StepSnapshot | null) => (step ? String(step.position) : '');
  return (
    <View>
      <Text variant="meta" color="inkMuted">
        {`${t('edit.step')} `}
        {kind === 'moved' ? (
          <OldNew from={position(from)} to={position(to)} />
        ) : (
          position(to ?? from)
        )}
      </Text>
      {kind === 'moved' ? (
        <Text numberOfLines={1}>{to!.text}</Text>
      ) : field === null || field === 'text' ? (
        <WordChanges from={from?.text ?? ''} to={to?.text ?? ''} />
      ) : (
        <Text>{t(`stepField.${field as 'timers'}`)}</Text>
      )}
    </View>
  );
}

/** A changed text with the words that were replaced. */
export function WordChanges({ from, to }: { from: string; to: string }) {
  return (
    <Text>
      {diffWords(from, to).map(({ text, kind }, index, parts) =>
        kind === 'same' ? (
          text
        ) : (
          <Text
            key={index}
            variant={kind === 'added' ? 'bodyBold' : 'body'}
            color={kind === 'added' ? 'ink' : 'inkMuted'}
            style={kind === 'removed' && styles.old}
          >
            {/* Old and new word stand next to each other, not in one another. */}
            {kind === 'added' && /\S$/.test(parts[index - 1]?.text ?? ' ') ? ' ' : null}
            {text}
          </Text>
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  old: { textDecorationLine: 'line-through' },
});
