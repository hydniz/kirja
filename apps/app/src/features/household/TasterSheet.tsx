import { dietTags, type DietTag } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Sheet } from '@/ui';
import type { Taster } from './use-household';

interface TasterSheetProps {
  householdId: string;
  /** Null to add someone, undefined while the sheet is closed. */
  taster: Taster | null | undefined;
  onClose: () => void;
}

export function TasterSheet({ taster, ...props }: TasterSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={taster !== undefined}
      onClose={props.onClose}
      title={taster?.name ?? t('tasters.new')}
    >
      {taster === undefined ? null : (
        <TasterForm key={taster?.id ?? 'new'} taster={taster} {...props} />
      )}
    </Sheet>
  );
}

function TasterForm({
  householdId,
  taster,
  onClose,
}: TasterSheetProps & { taster: Taster | null }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const [name, setName] = useState(taster?.name ?? '');
  const [preferences, setPreferences] = useState(taster?.preferencesText ?? '');
  const [diets, setDiets] = useState<DietTag[]>(taster?.dietTags ?? []);
  const [avoid, setAvoid] = useState(taster?.avoidIngredients.join(', ') ?? '');

  async function save() {
    const values = {
      name: name.trim(),
      preferencesText: preferences.trim(),
      dietTags: diets,
      avoidIngredients: avoid
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean),
    };
    await db.write(async (tx) => {
      if (taster) await tx.update('tasters', taster.id, values);
      else await tx.insert('tasters', { householdId, linkedUserId: null, ...values });
    });
    onClose();
  }

  return (
    <View style={styles.form}>
      <Input
        label={t('tasters.name')}
        value={name}
        onChangeText={setName}
        autoFocus={!taster}
        maxLength={120}
      />
      <Field label={t('tasters.diet')}>
        <View style={styles.chips}>
          {dietTags.map((tag) => (
            <Chip
              key={tag}
              label={t(`diet.${tag}`)}
              selected={diets.includes(tag)}
              onPress={() =>
                setDiets(diets.includes(tag) ? diets.filter((d) => d !== tag) : [...diets, tag])
              }
            />
          ))}
        </View>
      </Field>
      <Input label={t('tasters.avoid')} value={avoid} onChangeText={setAvoid} maxLength={500} />
      <Input
        label={t('tasters.preferences')}
        value={preferences}
        onChangeText={setPreferences}
        multiline
        maxLength={1000}
      />
      <View style={styles.buttons}>
        {taster && !taster.linkedUserId ? (
          <Button
            size="large"
            label={t('common.remove')}
            onPress={() => void db.write((tx) => tx.remove('tasters', taster.id)).then(onClose)}
          />
        ) : null}
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={name.trim() === ''}
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.md },
});
