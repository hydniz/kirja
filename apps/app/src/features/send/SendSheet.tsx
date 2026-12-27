import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { isWeb } from '@/lib/platform';
import { canSendText, sendText, shareText } from '@/lib/share';
import { ListRow, Sheet, Text } from '@/ui';
import { ListPrint } from './ListPrint';
import { listText, type ListToSend } from './send-list';

interface SendSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  hint: string;
  list: ListToSend;
}

/** Hands something to a person without Kirja, as text or on paper. */
export function SendSheet({ open, onClose, title, hint, list }: SendSheetProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [isPrinting, setPrinting] = useState(false);
  const close = () => {
    setCopied(false);
    onClose();
  };
  return (
    <>
      <Sheet open={open} onClose={close} title={title}>
        <Text variant="small" color="inkMuted">
          {hint}
        </Text>
        <View>
          {canSendText() ? (
            <ListRow
              icon="share"
              label={t('send.text')}
              onPress={() => void sendText(listText(list)).then(close)}
            />
          ) : null}
          {isWeb ? (
            <>
              <ListRow
                icon={copied ? 'check' : 'copy'}
                label={t(copied ? 'common.copied' : 'send.copy')}
                onPress={() => void shareText(listText(list)).then(setCopied)}
              />
              <ListRow
                icon="document"
                label={t('send.print')}
                onPress={() => {
                  close();
                  setPrinting(true);
                }}
              />
            </>
          ) : null}
        </View>
      </Sheet>
      {isPrinting ? <ListPrint list={list} onDone={() => setPrinting(false)} /> : null}
    </>
  );
}
