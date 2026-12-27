import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';
import { readPreference, writePreference } from '@/lib/preferences';
import type { Display } from '@kirja/contracts';
import { readDisplay, writeDisplay } from './comfort';
import { enlarged, scaleOf } from './scale';
import {
  dark,
  darkContrast,
  light,
  lightContrast,
  type as typeScale,
  type Palette,
  type TypeVariant,
} from './tokens';

export const themeChoices = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof themeChoices)[number];

interface ThemeValue {
  colors: Palette;
  scheme: 'light' | 'dark';
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
  /** Text size and other things that make this device easier to use. */
  display: Display;
  changeDisplay: (values: Partial<Display>) => void;
  /** Factor for texts, icons and buttons. */
  scale: number;
}

const palettes = { light, dark };
const contrasts = { light: lightContrast, dark: darkContrast };

const ThemeContext = createContext<ThemeValue | null>(null);

function storedChoice(): ThemeChoice {
  const stored = readPreference('theme');
  return themeChoices.find((choice) => choice === stored) ?? 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState(storedChoice);
  const scheme = choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;

  const [display, setDisplay] = useState(readDisplay);

  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      choice,
      colors: display.contrast ? contrasts[scheme] : palettes[scheme],
      display,
      changeDisplay(values) {
        const next = { ...display, ...values };
        writeDisplay(next);
        setDisplay(next);
      },
      scale: scaleOf(display),
      setChoice(next) {
        writePreference('theme', next);
        setChoiceState(next);
      },
    }),
    [scheme, choice, display],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeValue {
  const value = use(ThemeContext);
  if (!value) throw new Error('useTheme needs a ThemeProvider');
  return value;
}

/** Only what is needed to cook and shop. */
export const useSimpleView = (): boolean => useTheme().display.simple;

/** A text style in the size this device shows it. */
export function useType(variant: TypeVariant) {
  const { scale } = useTheme();
  return enlarged<TextStyle>(typeScale[variant], scale);
}
