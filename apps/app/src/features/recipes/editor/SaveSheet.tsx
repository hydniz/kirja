import { diffContent, type RecipeContent } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Field, Input, Sheet, Switch, Tabs } from '@/ui';
import { ChangeList } from '../ChangeList';
import { languageName } from '../languages';

export interface SaveChoice {
  isMinor: boolean;
  changeNote: string | null;
  /** The text becomes the new original instead of updating the translation. */
  makeOriginal: boolean;
}

interface SaveSheetProps {
  /** The edited recipe, null while the sheet is closed. */
  content: RecipeContent | null;
  before: RecipeContent;
  /** Number of the version that will be created. */
  number: number;
  /** Set when a translation was edited. */
  originalLanguage: string | null;
  onClose: () => void;
  onSave: (choice: SaveChoice) => Promise<void>;
}

/** Shows what changed and asks why, before a new version is created. */
export function SaveSheet({ content, onClose, ...props }: SaveSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={content !== null}
      onClose={onClose}
      title={t('recipe.version', { number: props.number })}
    >
      {content ? <SaveForm content={content} {...props} /> : null}
    </Sheet>
  );
}

function SaveForm({
  content,
  before,
  originalLanguage,
  onSave,
}: Omit<SaveSheetProps, 'onClose' | 'number'> & { content: RecipeContent }) {
  const { t, i18n } = useTranslation();
  const [note, setNote] = useState('');
  const [isMinor, setMinor] = useState(false);
  const [target, setTarget] = useState<'translation' | 'original'>('translation');
  const [busy, setBusy] = useState(false);
  const name = (language: string) => languageName(language, i18n.language);
  return (
    <View style={styles.form}>
      <ChangeList changes={diffContent(before, content)} language={content.language} />
      {originalLanguage ? (
        <Field label={t('edit.inLanguage')}>
          <Tabs
            label={t('edit.inLanguage')}
            value={target}
            options={[
              { value: 'translation', label: name(originalLanguage) },
              { value: 'original', label: name(content.language) },
            ]}
            onChange={setTarget}
          />
        </Field>
      ) : null}
      <Input label={t('edit.note')} value={note} onChangeText={setNote} maxLength={500} />
      <Switch label={t('edit.correction')} value={isMinor} onChange={setMinor} />
      <Button
        size="large"
        kind="primary"
        label={t('common.save')}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void onSave({
            isMinor,
            changeNote: note.trim() || null,
            makeOriginal: target === 'original',
          }).finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg, paddingTop: space.xs } });
