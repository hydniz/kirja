import { normalize } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Input, ListRow, Sheet } from '@/ui';
import { commonLanguages, languageName } from './languages';

interface LanguagePickerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  selected?: string;
  except?: readonly string[];
  onPick: (language: string) => void;
}

export function LanguagePicker({ open, onClose, title, ...props }: LanguagePickerProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open ? <Languages {...props} /> : null}
    </Sheet>
  );
}

function Languages({
  selected,
  except = [],
  onPick,
}: Omit<LanguagePickerProps, 'open' | 'onClose' | 'title'>) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const wanted = normalize(search);
  const all = selected ? [...new Set([selected, ...commonLanguages])] : commonLanguages;
  return (
    <View>
      <Input
        label={t('recipes.search')}
        hideLabel
        icon="search"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
      />
      {all
        .filter((language) => !except.includes(language))
        .map((language) => ({ language, name: languageName(language, i18n.language) }))
        .filter(({ name }) => normalize(name).includes(wanted))
        .map(({ language, name }) => (
          <ListRow
            key={language}
            label={name}
            selected={language === selected}
            onPress={() => onPick(language)}
          />
        ))}
    </View>
  );
}
