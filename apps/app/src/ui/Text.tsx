import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { type as typeScale, type Palette, type TypeVariant } from '@/theme/tokens';

export interface TextProps extends NativeTextProps {
  variant?: TypeVariant;
  color?: keyof Palette;
}

const headings: TypeVariant[] = ['display', 'title', 'heading'];

export function Text({ variant = 'body', color = 'ink', style, ...props }: TextProps) {
  const { colors } = useTheme();
  return (
    <NativeText
      role={headings.includes(variant) ? 'heading' : undefined}
      {...props}
      style={[typeScale[variant], { color: colors[color], fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
