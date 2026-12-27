import { nameWithAmount } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import type { ListToSend } from '@/features/send/send-list';
import { useAmountText } from '@/lib/amount';
import type { Shopping } from './use-shopping';

/** What is still to buy. */
export function useListToSend({ list, groups }: Shopping): ListToSend {
  const { t } = useTranslation();
  const amountText = useAmountText();
  return {
    title: list?.name || t('shopping.list'),
    isChecklist: true,
    groups: groups
      .map(({ aisle, items }) => ({
        name: t(`aisles.${aisle}` as 'aisles.other'),
        items: items
          // Things that were just checked off stay in their place for a moment.
          .filter(({ item }) => item.checkedAt === null)
          .map(({ item, product, remaining }) => {
            const quantity = remaining?.partly ? remaining.quantity : item.quantity;
            const isShort = product.isKnown && product.name === item.text;
            const name = isShort ? nameWithAmount(product, quantity, item.unit) : item.text;
            return {
              text: item.note ? `${name} (${item.note})` : name,
              amount: amountText({ quantity, unit: item.unit }, product),
            };
          }),
      }))
      .filter((group) => group.items.length > 0),
  };
}
