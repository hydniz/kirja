import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { RequestError } from '@/data/api-client';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Spinner, Text } from '@/ui';
import { choosePdfs, readPdf, type PdfFile } from './pdf-files';

interface AddPdfProps {
  /** Called for every file on its own, with its pages in order. */
  onAdded: (mediaIds: string[]) => void;
}

/** Turns the pages of PDF files into photos to read. */
export function AddPdf({ onAdded }: AddPdfProps) {
  const { t } = useTranslation();
  const { api: client, media } = useApp();
  const [left, setLeft] = useState(0);
  const [messages, setMessages] = useState<string[]>([]);

  async function add(files: readonly PdfFile[]) {
    setMessages([]);
    const said: string[] = [];
    for (const [index, file] of files.entries()) {
      setLeft(files.length - index);
      const { name } = file;
      try {
        const { uris, total } = await readPdf(client, file);
        const ids: string[] = [];
        for (const uri of uris) ids.push(await media.add(uri, null));
        onAdded(ids);
        if (total > uris.length) {
          said.push(t('import.pdfLong', { name, count: uris.length, total }));
        }
      } catch (error) {
        said.push(t(messageOf(error), { name }));
      }
    }
    setMessages(said);
    setLeft(0);
  }
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Button
          icon="document"
          label={t('import.pdf')}
          disabled={left > 0}
          onPress={() => void choosePdfs().then(add)}
        />
        {left > 0 ? (
          <View style={styles.row} role="status">
            <Spinner />
            <Text variant="small" color="inkMuted">
              {t('import.pdfReading', { count: left })}
            </Text>
          </View>
        ) : null}
      </View>
      {messages.map((message) => (
        <Text key={message} variant="small" color="accent" role="alert">
          {message}
        </Text>
      ))}
    </View>
  );
}

function messageOf(error: unknown) {
  const code = error instanceof RequestError ? error.code : null;
  if (code === 'offline') return 'import.pdfOffline';
  if (code === 'payload_too_large') return 'import.pdfTooLarge';
  if (code === 'rate_limited') return 'import.pdfTooMany';
  return 'import.pdfUnreadable';
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
