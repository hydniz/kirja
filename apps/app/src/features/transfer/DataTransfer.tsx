import type { ImportResult } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useActiveHousehold } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Button, Confirm, Notice, Section, Text } from '@/ui';
import { chooseFile, exportData, importData, type ChosenFile } from './files';

/** Takes all recipes, plans and photos along, as one file. */
export function DataTransfer() {
  const { t } = useTranslation();
  const { api, sync } = useApp();
  const household = useActiveHousehold();
  const { run, busy, code, error } = useAction();
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isImporting, setImporting] = useState(false);

  return (
    <View style={styles.parts}>
      <Section title={t('data.takeAlong')} help={t('data.exportHelp')}>
        <View style={styles.buttons}>
          <Button
            label={t('data.export')}
            disabled={busy}
            onPress={() => {
              setResult(null);
              void run(async () => {
                // The file is made on the server and should not miss the latest changes.
                await sync.run();
                await exportData(api);
              });
            }}
          />
        </View>
      </Section>
      <Section title={t('data.bringBack')} help={t('data.importHelp')}>
        <View style={styles.buttons}>
          <Button
            label={t('data.import')}
            disabled={busy || !household}
            onPress={async () => {
              setResult(null);
              const chosen = await chooseFile();
              if (chosen) setFile(chosen);
            }}
          />
        </View>
      </Section>
      {isImporting ? (
        <Text color="inkMuted" role="status">
          {t('data.running')}
        </Text>
      ) : null}
      {result ? (
        <Text role="status">
          {t(result.recipes > 0 ? 'data.done' : 'data.nothingNew', {
            count: result.recipes,
            photos: result.photos,
          })}
        </Text>
      ) : null}
      {result && result.failed > 0 ? (
        <Notice text={t('data.failed', { count: result.failed })} />
      ) : null}
      {error ? (
        <Text color="accent" role="alert">
          {code === 'validation_failed'
            ? t('data.wrongFile')
            : code === 'rate_limited'
              ? t('data.importing')
              : error}
        </Text>
      ) : null}
      <Confirm
        open={file !== null}
        onClose={() => setFile(null)}
        title={t('data.import')}
        text={t('data.importText', { name: household?.name })}
        action={t('data.import')}
        onConfirm={() => {
          if (!file || !household) return;
          setFile(null);
          setImporting(true);
          void run(async () => {
            await sync.run();
            setResult(await importData(api, file, household.id));
            await sync.run();
          }).finally(() => setImporting(false));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { gap: space.lg },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
