import type { Unit } from '@kirja/contracts';
import { unitName } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { Select } from '@/ui';

/** Units that things in the store and at home are counted in. */
const units: readonly Unit[] = [
  'piece',
  'g',
  'kg',
  'ml',
  'l',
  'pack',
  'can',
  'jar',
  'bottle',
  'bunch',
];

interface UnitFieldProps {
  value: Unit;
  onChange: (unit: Unit) => void;
}

export function UnitField({ value, onChange }: UnitFieldProps) {
  const { t } = useTranslation();
  const options = useUnitOptions(value);
  return <Select label={t('pantry.unit')} value={value} options={options} onChange={onChange} />;
}

/** The same, but an ingredient can also have none. */
export function OptionalUnitField({
  value,
  onChange,
}: {
  value: Unit | null;
  onChange: (unit: Unit | null) => void;
}) {
  const { t } = useTranslation();
  const options = useUnitOptions(value);
  return (
    <Select<Unit | null>
      label={t('pantry.unit')}
      value={value}
      options={[{ value: null, label: t('pantry.noUnit') }, ...options]}
      onChange={onChange}
    />
  );
}

function useUnitOptions(value: Unit | null) {
  const { i18n } = useTranslation();
  const offered = value === null || units.includes(value) ? units : [value, ...units];
  return offered.map((unit) => ({ value: unit, label: unitName(unit, 1, i18n.language) }));
}
