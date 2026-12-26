import type { Taster } from '@kirja/contracts';
import { sourcesFor, textLanguage, type Nutrient } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, ListRow, Notice, Section, Sheet, Text } from '@/ui';
import { useHelpfulDishes, useNutrientHints } from './use-nutrients';

/** Says calmly when the plan of several weeks brings little of something. Only for who asked. */
export function NutrientHint() {
  const { t, i18n } = useTranslation();
  const hints = useNutrientHints();
  const [open, setOpen] = useState(false);
  if (!hints) return null;
  const { lacking, person, dismiss } = hints;
  const names = new Intl.ListFormat(i18n.language).format(
    lacking.map((nutrient) => t(`nutrients.names.${nutrient}`)),
  );
  return (
    <>
      <Notice text={t('nutrients.little', { names })}>
        <View style={styles.actions}>
          <Button
            label={t('nutrients.show')}
            aria-haspopup="dialog"
            onPress={() => setOpen(true)}
          />
          <Button kind="quiet" label={t('nutrients.dismiss')} onPress={dismiss} />
        </View>
      </Notice>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('nutrients.title')}>
        {open ? (
          <View style={styles.content}>
            <Text>{t('nutrients.explained')}</Text>
            {lacking.map((nutrient) => (
              <Help
                key={nutrient}
                nutrient={nutrient}
                person={person}
                onOpen={(id) => {
                  setOpen(false);
                  router.push(`/recipe/${id}`);
                }}
              />
            ))}
            <Text variant="small" color="inkMuted">
              {t('nutrients.noAdvice')}
            </Text>
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

function Help({
  nutrient,
  person,
  onOpen,
}: {
  nutrient: Nutrient;
  person: Taster;
  onOpen: (recipeId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const dishes = useHelpfulDishes(nutrient, person);
  const sources = sourcesFor(nutrient, person, textLanguage(i18n.language));
  return (
    <Section title={t(`nutrients.titles.${nutrient}`)}>
      {sources.length > 0 ? (
        <Text color="inkMuted">{t('nutrients.sources', { names: sources.join(', ') })}</Text>
      ) : null}
      {dishes && dishes.length > 0 ? (
        <View>
          {dishes.map(({ recipe }) => (
            <ListRow key={recipe.id} label={recipe.title} onPress={() => onOpen(recipe.id)} />
          ))}
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  actions: { flexDirection: 'row', gap: space.sm },
});
