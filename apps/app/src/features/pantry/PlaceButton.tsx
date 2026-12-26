import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ListRow, Sheet } from '@/ui';
import { locations, type Location } from './store';

interface PlaceButtonProps {
  /** What is put there. */
  name: string;
  value: Location;
  onChange: (place: Location) => void;
}

/** Where something from a purchase goes. */
export function PlaceButton({ name, value, onChange }: PlaceButtonProps) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const text = t(`pantry.places.${value}`);
  return (
    <>
      <Button
        label={text}
        aria-label={`${t('pantry.place')} ${name}: ${text}`}
        aria-haspopup="dialog"
        onPress={() => setOpen(true)}
      />
      <Sheet open={isOpen} onClose={() => setOpen(false)} title={name || t('pantry.place')}>
        {locations.map((place) => (
          <ListRow
            key={place}
            label={t(`pantry.places.${place}`)}
            selected={place === value}
            onPress={() => {
              onChange(place);
              setOpen(false);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
