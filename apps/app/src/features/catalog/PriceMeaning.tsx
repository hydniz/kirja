import type { Price, Unit } from '@kirja/contracts';
import {
  convertMeasure,
  convertMoney,
  formatAmount,
  toMeasure,
  unitName,
  type Product,
} from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { Text } from '@/ui';
import { useMoney } from '@/features/totals/use-money';
import { formatMoney } from '@/lib/format';

/** Things a recipe rarely counts in, so nobody knows what a part of them costs. */
const packages: ReadonlySet<Unit> = new Set<Unit>(['pack', 'can', 'jar', 'bottle', 'bunch']);

interface PriceMeaningProps {
  product: Product;
  price: Omit<Price, 'paidOn' | 'unit'> & { unit: Unit };
}

/** Says in words what was typed in, and what a kilo, a liter or one of them costs then. */
export function PriceMeaning({ product, price }: PriceMeaningProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const { amount, currency, quantity, unit } = price;
  const { kind, value } = toMeasure(quantity, unit);
  const isWeighed = kind === 'mass' || kind === 'volume';
  const perOne = (amount / value) * (isWeighed ? 1000 : 1);
  const base = kind === 'mass' ? 'kg' : kind === 'volume' ? 'l' : unit;
  const own = convertMoney(perOne, currency, money);
  const isVague =
    packages.has(unit) &&
    convertMeasure({ kind, value }, 'mass', product) === null &&
    convertMeasure({ kind, value }, 'volume', product) === null;
  const words = {
    paid: formatMoney(amount, currency),
    amount: formatAmount({ quantity, unit }, i18n.language),
    price: formatMoney(perOne, currency),
    unit: unitName(base, 1, i18n.language),
  };
  return (
    <Text variant="small" role="status">
      {t(quantity === 1 && unit === base ? 'totals.priceIs' : 'totals.priceMeans', words)}
      {currency !== money.currency && own !== null
        ? ` ${t('totals.priceInOwn', { price: formatMoney(own, money.currency) })}`
        : ''}
      {isVague ? ` ${t('totals.priceVague')}` : ''}
    </Text>
  );
}
