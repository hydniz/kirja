import {
  StyleSheet,
  Text as NativeText,
  type TextProps as NativeTextProps,
  type TextStyle,
} from 'react-native';
import { enlarged } from '@/theme/scale';
import { useTheme } from '@/theme/theme';
import { type as typeScale, type Palette, type TypeVariant } from '@/theme/tokens';

export interface TextProps extends NativeTextProps {
  variant?: TypeVariant;
  color?: keyof Palette;
}

const fontVariant = ['tabular-nums' as const];

/** Level of the variants that are headings. */
const levels: Partial<Record<TypeVariant, number>> = { display: 1, title: 1, heading: 2 };

export function Text({ variant = 'body', color = 'ink', style, ...props }: TextProps) {
  const { colors, scale } = useTheme();
  const level = levels[variant];
  // Also sizes that a page sets itself follow the chosen text size.
  const own = [typeScale[variant], { color: colors[color], fontVariant }, style];
  return (
    <NativeText
      {...(level && (props.role ?? 'heading') === 'heading'
        ? { role: 'heading', 'aria-level': level }
        : null)}
      {...props}
      style={scale === 1 ? own : enlarged(StyleSheet.flatten(own) as TextStyle, scale)}
    />
  );
}
