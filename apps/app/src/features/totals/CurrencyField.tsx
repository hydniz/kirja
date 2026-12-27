import { currencies } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { currencyName } from '@/lib/currency';
import { Select } from '@/ui';

interface CurrencyFieldProps {
  value: string;
  onChange: (currency: string) => void;
  help?: string;
}

export function CurrencyField({ value, onChange, help }: CurrencyFieldProps) {
  const { t, i18n } = useTranslation();
  // A receipt can bring one that is not in the list.
  const offered: readonly string[] = (currencies as readonly string[]).includes(value)
    ? currencies
    : [value, ...currencies];
  return (
    <Select
      label={t('totals.currency')}
      value={value}
      help={help}
      options={offered.map((code) => {
        const name = currencyName(code, i18n.language);
        return { value: code, label: name === code ? code : `${name} (${code})` };
      })}
      onChange={onChange}
    />
  );
}
