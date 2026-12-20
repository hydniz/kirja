import type { RecipeVariant, RecipeVersion } from '@kirja/contracts';
import { emptyTranslation, translateTimerLabels, type TranslatedTexts } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Input, Section, Text, useWideLayout } from '@/ui';

/** Texts as typed. Empty ones count as missing. */
export interface TranslationDraft {
  texts: TranslatedTexts;
  variantName: string;
}

export const toTranslationDraft = (
  texts: TranslatedTexts | null,
  variantName: string,
): TranslationDraft => {
  const { title, description, notes, yieldText, groups, ingredients, steps } =
    texts ?? emptyTranslation;
  return {
    texts: { title, description, notes, yieldText, groups, ingredients, steps },
    variantName,
  };
};

/** What is stored: without the parts that were left empty, with names for the timers. */
export function finishTranslation(
  { texts }: TranslationDraft,
  version: RecipeVersion,
  language: string,
): TranslatedTexts {
  const steps = new Map(version.steps.map((step) => [step.id, step]));
  return {
    title: texts.title.trim(),
    description: texts.description.trim(),
    notes: texts.notes.trim(),
    yieldText: texts.yieldText?.trim() || null,
    groups: Object.fromEntries(Object.entries(texts.groups).filter(([, name]) => name.trim())),
    ingredients: Object.fromEntries(
      Object.entries(texts.ingredients).filter(([, item]) => item.displayName.trim()),
    ),
    steps: Object.fromEntries(
      Object.entries(texts.steps).flatMap(([id, step]) => {
        const original = steps.get(id);
        if (!original || !step.text.trim()) return [];
        const found = translateTimerLabels(original.timers, step.text, language);
        return [[id, { text: step.text, timerLabels: { ...step.timerLabels, ...found } }]];
      }),
    ),
  };
}

interface TranslationEditorProps {
  version: RecipeVersion;
  variant: RecipeVariant;
  /** The first variant has a name of its own in every language. */
  showVariantName: boolean;
  draft: TranslationDraft;
  onChange: (draft: TranslationDraft) => void;
}

/** The original next to its translation, line by line. */
export function TranslationEditor(props: TranslationEditorProps) {
  const { version, variant, showVariantName, draft, onChange } = props;
  const { t } = useTranslation();
  const { texts } = draft;
  const change = (changes: Partial<TranslatedTexts>) =>
    onChange({ ...draft, texts: { ...texts, ...changes } });
  return (
    <View style={styles.sections}>
      <View>
        <Line
          label={t('edit.title')}
          original={version.title}
          value={texts.title}
          onChange={(title) => change({ title })}
        />
        {showVariantName ? (
          <Line
            label={t('recipe.variant')}
            original={variant.name}
            value={draft.variantName}
            onChange={(variantName) => onChange({ ...draft, variantName })}
          />
        ) : null}
        {version.yieldText ? (
          <Line
            label={t('edit.yield')}
            original={version.yieldText}
            value={texts.yieldText ?? ''}
            onChange={(yieldText) => change({ yieldText })}
          />
        ) : null}
        {version.description ? (
          <Line
            multiline
            label={t('recipe.description')}
            original={version.description}
            value={texts.description}
            onChange={(description) => change({ description })}
          />
        ) : null}
      </View>
      <Section title={t('recipe.ingredients')}>
        <View>
          {version.ingredientGroups.map((group, index) => (
            <View key={index}>
              {group.name ? (
                <Line
                  label={t('edit.group')}
                  original={group.name}
                  value={texts.groups[index] ?? ''}
                  onChange={(name) => change({ groups: { ...texts.groups, [index]: name } })}
                />
              ) : null}
              {group.items.map((item) => {
                const value = texts.ingredients[item.id] ?? {
                  displayName: '',
                  preparation: null,
                  note: null,
                };
                const set = (changes: Partial<typeof value>) =>
                  change({
                    ingredients: { ...texts.ingredients, [item.id]: { ...value, ...changes } },
                  });
                return (
                  <View key={item.id}>
                    <Line
                      label={t('edit.ingredient')}
                      original={item.displayName}
                      value={value.displayName}
                      onChange={(displayName) => set({ displayName })}
                    />
                    {(['preparation', 'note'] as const).map((field) =>
                      item[field] ? (
                        <Line
                          key={field}
                          optional
                          label={t(`translate.${field}`)}
                          original={item[field]}
                          value={value[field] ?? ''}
                          onChange={(text) => set({ [field]: text || null })}
                        />
                      ) : null,
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </Section>
      <Section title={t('recipe.steps')}>
        <View>
          {version.steps.map((step, index) => (
            <Line
              key={step.id}
              multiline
              label={t('edit.stepNumber', { number: index + 1 })}
              original={step.text}
              value={texts.steps[step.id]?.text ?? ''}
              onChange={(text) =>
                change({
                  steps: {
                    ...texts.steps,
                    [step.id]: { timerLabels: texts.steps[step.id]?.timerLabels ?? {}, text },
                  },
                })
              }
            />
          ))}
        </View>
      </Section>
      {version.notes ? (
        <Section title={t('recipe.notes')}>
          <Line
            multiline
            label={t('recipe.notes')}
            original={version.notes}
            value={texts.notes}
            onChange={(notes) => change({ notes })}
          />
        </Section>
      ) : null}
    </View>
  );
}

function Line({
  label,
  original,
  value,
  onChange,
  optional,
  multiline,
}: {
  label: string;
  original: string;
  value: string;
  onChange: (value: string) => void;
  /** Can stay empty without counting as missing. */
  optional?: boolean;
  multiline?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const wide = useWideLayout();
  const [height, setHeight] = useState(0);
  const missing = !optional && value.trim() === '';
  return (
    <View style={[styles.line, wide && styles.lineWide, { borderBottomColor: colors.line }]}>
      <View
        style={[styles.original, wide && styles.beside]}
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      >
        <Text color="inkMuted" selectable>
          {original}
        </Text>
        {missing ? (
          <Text variant="meta" color="warning">
            {t('translate.missing')}
          </Text>
        ) : null}
      </View>
      <View style={wide ? styles.half : undefined}>
        <Input
          label={`${label}: ${original}`.slice(0, 120)}
          hideLabel
          placeholder={label}
          value={value}
          multiline={multiline}
          minHeight={multiline ? Math.max(72, height) : undefined}
          onChangeText={onChange}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space.lg },
  line: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1 },
  lineWide: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl },
  original: { flex: 1, gap: 2 },
  half: { flex: 1 },
  // On one line with the text in the field next to it.
  beside: { paddingTop: 11 },
});
