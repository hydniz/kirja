import { dayOf } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { describeDeviation } from '@/features/cook/describe';
import { Photo } from '@/features/photos/Photo';
import { useApp } from '@/features/session/AppProvider';
import { formatDayLong } from '@/lib/format';
import { radius, space } from '@/theme/tokens';
import { Button, Confirm, Field, ListRow, Sheet, Text } from '@/ui';
import { removeCookLog, type CookedMeal } from './queries';

interface LogSheetProps {
  meal: CookedMeal | null;
  /** Name of the cook, when there are several. */
  cook: string | undefined;
  canRemove: boolean;
  onClose: () => void;
}

/** Everything that was written down about one cooked dish. */
export function LogSheet({ meal, cook, canRemove, onClose }: LogSheetProps) {
  const { t } = useTranslation();
  const { db } = useApp();
  const [removing, setRemoving] = useState<string | null>(null);
  return (
    <>
      <Sheet open={meal !== null} onClose={onClose} title={meal?.title ?? ''}>
        {meal ? (
          <Log
            meal={meal}
            cook={cook}
            onClose={onClose}
            onRemove={
              canRemove
                ? () => {
                    setRemoving(meal.session.id);
                    onClose();
                  }
                : undefined
            }
          />
        ) : null}
      </Sheet>
      <Confirm
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('history.removeTitle')}
        text={t('history.removeText')}
        action={t('common.delete')}
        onConfirm={async () => {
          if (removing) await removeCookLog(db, removing);
          setRemoving(null);
        }}
      />
    </>
  );
}

function Log({
  meal: { session, title, language, hasRecipe, photoIds, eaters },
  cook,
  onClose,
  onRemove,
}: {
  meal: CookedMeal;
  cook: string | undefined;
  onClose: () => void;
  onRemove: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const stars = (value: number) => t('cook.stars', { count: value });
  const facts: [label: string, value: string | null][] = [
    [t('cook.overall'), session.ratingOverall && stars(session.ratingOverall)],
    [t('cook.taste'), session.ratingTaste && stars(session.ratingTaste)],
    [t('cook.effort'), session.effort && t(`cook.effort_${session.effort}`)],
    [t('cook.result'), session.result && t(`cook.result_${session.result}`)],
    [t('cook.again'), session.cookAgain && t(`cook.again_${session.cookAgain}`)],
  ].map(([label, value]) => [String(label), value ? String(value) : null]);
  const known = facts.filter(([, value]) => value !== null);
  return (
    <View style={styles.form}>
      <Text color="inkMuted">
        {[
          formatDayLong(dayOf(session.finishedAt)),
          cook ? t('history.cookedBy', { name: cook }) : null,
        ]
          .filter(Boolean)
          .join(', ')}
      </Text>
      {photoIds.length > 0 ? (
        <View style={styles.photos}>
          {photoIds.map((mediaId) => (
            <Photo key={mediaId} mediaId={mediaId} size="320" title={title} style={styles.photo} />
          ))}
        </View>
      ) : null}
      {known.length > 0 ? (
        <View>
          {known.map(([label, value]) => (
            <ListRow key={label} label={label} value={value ?? ''} />
          ))}
        </View>
      ) : null}
      {eaters.length > 0 ? (
        <Field label={t('cook.tasters')}>
          {eaters.map(({ tasterId, name, verdict }) => (
            <Text key={tasterId}>
              {verdict === 'neutral' ? name : t(`cook.verdict_${verdict}`, { name })}
            </Text>
          ))}
        </Field>
      ) : null}
      {session.deviations.length > 0 ? (
        <Field label={t('cook.differences')}>
          {session.deviations.map((deviation) => (
            <Text key={deviation.id}>{describeDeviation(deviation, t, language)}</Text>
          ))}
        </Field>
      ) : null}
      {session.notes ? (
        <Field label={t('cook.notes')}>
          <Text>{session.notes}</Text>
        </Field>
      ) : null}
      <View style={styles.end}>
        {hasRecipe ? (
          <Button
            kind="primary"
            label={t('plan.open')}
            onPress={() => {
              onClose();
              router.push({
                pathname: '/recipe/[id]',
                params: {
                  id: session.recipeId,
                  variant: session.variantId,
                  version: session.versionId,
                },
              });
            }}
          />
        ) : null}
        {onRemove ? <Button icon="trash" label={t('common.delete')} onPress={onRemove} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photo: { width: 96, height: 96, borderRadius: radius.control },
  end: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
