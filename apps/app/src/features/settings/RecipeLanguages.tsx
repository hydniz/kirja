import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LanguagePicker } from '@/features/recipes/LanguagePicker';
import { languageName } from '@/features/recipes/languages';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, IconButton, moveItem, Section, SortableList, Text } from '@/ui';
import { useChangeSettings, useSettings } from './use-settings';

/** Languages someone reads recipes in. The first one a recipe has is shown. */
export function RecipeLanguages() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const languages = useSettings()?.recipeLanguages ?? [];
  const change = useChangeSettings();
  const [adding, setAdding] = useState(false);
  const save = (recipeLanguages: string[]) => void change({ recipeLanguages });
  return (
    <Section
      title={t('languages.title')}
      help={t('languages.help')}
      action={<Button icon="plus" label={t('languages.add')} onPress={() => setAdding(true)} />}
    >
      <SortableList
        items={languages}
        keyOf={(language) => language}
        onMove={(from, to) => save(moveItem(languages, from, to))}
        renderItem={(language, handle) => (
          <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
            <Text style={styles.name}>{languageName(language, i18n.language)}</Text>
            {languages.length > 1 ? (
              <IconButton
                kind="quiet"
                icon="close"
                label={`${t('common.remove')}, ${languageName(language, i18n.language)}`}
                caption={t('common.remove')}
                onPress={() => save(languages.filter((other) => other !== language))}
              />
            ) : null}
            {handle}
          </View>
        )}
      />
      <LanguagePicker
        open={adding}
        onClose={() => setAdding(false)}
        title={t('languages.add')}
        except={languages}
        onPick={(language) => {
          save([...languages, language]);
          setAdding(false);
        }}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1 },
  name: { flex: 1, paddingRight: space.md },
});
