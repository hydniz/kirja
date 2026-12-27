import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDateOnly } from '@/lib/format';
import { Button, Sheet } from '@/ui';
import { ExpiryField } from './ExpiryField';

interface ExpiryButtonProps {
  /** What the date belongs to. */
  name: string;
  value: string | null;
  onChange: (date: string | null) => void;
}

/** The date read from a package, to check and correct. */
export function ExpiryButton({ name, value, onChange }: ExpiryButtonProps) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const text = value
    ? t('pantry.until', { date: `${formatDateOnly(value)} ${value.slice(0, 4)}` })
    : t('pantry.noDate');
  return (
    <>
      <Button
        label={text}
        aria-label={`${t('pantry.expires')} ${name}: ${text}`}
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      />
      <Sheet open={isOpen} onClose={() => setOpen(false)} title={name || t('pantry.expires')}>
        <ExpiryField value={value} isGuess={false} onChange={onChange} />
        <Button
          size="large"
          kind="primary"
          label={t('common.done')}
          onPress={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}
