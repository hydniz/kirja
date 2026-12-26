import { nameWithAmount } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAmountText } from '@/lib/amount';
import { isWeb } from '@/lib/platform';
import { canSendText, sendText, shareText } from '@/lib/share';
import { ListRow, Sheet, Text } from '@/ui';
import { ListPrint } from './ListPrint';
import { listText, type ListToSend } from './send-list';
import type { Shopping } from './use-shopping';

interface SendSheetProps {
  open: boolean;
  onClose: () => void;
  shopping: Shopping;
}

/** Hands what is still to buy to someone without Kirja. */
export function SendSheet({ open, onClose, shopping }: SendSheetProps) {
  const { t } = useTranslation();
  const list = useListToSend(shopping);
  const [copied, setCopied] = useState(false);
  const [isPrinting, setPrinting] = useState(false);
  const close = () => {
    setCopied(false);
    onClose();
  };
  return (
    <>
      <Sheet open={open} onClose={close} title={t('shopping.send')}>
        <Text variant="small" color="inkMuted">
          {t('shopping.sendHint')}
        </Text>
        <View>
          {canSendText() ? (
            <ListRow
              icon="share"
              label={t('shopping.sendText')}
              onPress={() => void sendText(listText(list)).then(close)}
            />
          ) : null}
          {isWeb ? (
            <>
              <ListRow
                icon={copied ? 'check' : 'copy'}
                label={t(copied ? 'common.copied' : 'shopping.copyText')}
                onPress={() => void shareText(listText(list)).then(setCopied)}
              />
              <ListRow
                icon="document"
                label={t('shopping.print')}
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

function useListToSend({ list, groups }: Shopping): ListToSend {
  const { t } = useTranslation();
  const amountText = useAmountText();
  return {
    title: list?.name || t('shopping.list'),
    groups: groups
      .map(({ aisle, items }) => ({
        name: t(`aisles.${aisle}` as 'aisles.other'),
        items: items
          // Things that were just checked off stay in their place for a moment.
          .filter(({ item }) => item.checkedAt === null)
          .map(({ item, product, remaining }) => {
            const quantity = remaining?.partly ? remaining.quantity : item.quantity;
            const isShort = product.isKnown && product.name === item.text;
            return {
              text: isShort ? nameWithAmount(product, quantity, item.unit) : item.text,
              amount: amountText({ quantity, unit: item.unit }, product),
            };
          }),
      }))
      .filter((group) => group.items.length > 0),
  };
}
