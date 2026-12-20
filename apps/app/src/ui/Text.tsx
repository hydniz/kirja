import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { type as typeScale, type Palette, type TypeVariant } from '@/theme/tokens';

export interface TextProps extends NativeTextProps {
  variant?: TypeVariant;
  color?: keyof Palette;
}

/** Level of the variants that are headings. */
const levels: Partial<Record<TypeVariant, number>> = { display: 1, title: 1, heading: 2 };

export function Text({ variant = 'body', color = 'ink', style, ...props }: TextProps) {
  const { colors } = useTheme();
  const level = levels[variant];
  return (
    <NativeText
      {...(level && (props.role ?? 'heading') === 'heading'
        ? { role: 'heading', 'aria-level': level }
        : null)}
      {...props}
      style={[typeScale[variant], { color: colors[color], fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
