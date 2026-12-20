import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { readPreference, writePreference } from '@/lib/preferences';
import { dark, light, type Palette } from './tokens';

export const themeChoices = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof themeChoices)[number];

interface ThemeValue {
  colors: Palette;
  scheme: 'light' | 'dark';
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function storedChoice(): ThemeChoice {
  const stored = readPreference('theme');
  return themeChoices.find((choice) => choice === stored) ?? 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState(storedChoice);
  const scheme = choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;

  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      choice,
      colors: scheme === 'dark' ? dark : light,
      setChoice(next) {
        writePreference('theme', next);
        setChoiceState(next);
      },
    }),
    [scheme, choice],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeValue {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme needs a ThemeProvider');
  return value;
}
