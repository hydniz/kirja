import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, type PressableProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space, touch, type Palette } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Reach } from './Reach';
import { Spinner } from './Spinner';
import { Text } from './Text';

type Kind = 'primary' | 'strong' | 'outline' | 'quiet';

interface BaseProps extends Omit<PressableProps, 'children' | 'style'> {
  kind?: Kind;
  size?: 'small' | 'large';
  ref?: Ref<ComponentRef<typeof Pressable>>;
}
type ButtonProps = BaseProps & {
  label: string;
  icon?: IconName;
  grow?: boolean;
  /** Works on it: a spinner turns and more taps do nothing. */
  busy?: boolean;
};
type IconButtonProps = Omit<BaseProps, 'size'> & {
  label: string;
  icon: IconName;
  /** `field` is as high as an input. */
  size?: 'small' | 'field' | 'large';
};

const textColor: Record<Kind, keyof Palette> = {
  primary: 'accentInk',
  strong: 'bg',
  outline: 'ink',
  quiet: 'inkMuted',
};

function useFrame(kind: Kind) {
  const { colors } = useTheme();
  return {
    primary: { backgroundColor: colors.accent, borderColor: colors.accent },
    strong: { backgroundColor: colors.ink, borderColor: colors.ink },
    outline: { backgroundColor: colors.surface, borderColor: colors.line },
    quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
  }[kind];
}

export function Button({
  label,
  icon,
  kind = 'outline',
  size = 'small',
  grow,
  busy = false,
  disabled,
  onPress,
  ...props
}: ButtonProps) {
  const frame = useFrame(kind);
  const large = size === 'large';
  // Large system texts wrap, cut off labels would say nothing.
  const lines = useWindowDimensions().fontScale > 1.2 ? 3 : 1;
  return (
    <Pressable
      role="button"
      disabled={disabled && !busy}
      aria-busy={busy}
      hitSlop={large ? 0 : 2}
      {...props}
      // Stays focusable, so that people with a keyboard or screen reader do not lose their place.
      onPress={busy ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        frame,
        {
          minHeight: large ? 52 : 40,
          paddingVertical: space.xs,
          paddingHorizontal: large ? space.xl : 14,
        },
        grow && styles.grow,
        pressed && !busy && styles.pressed,
        disabled && !busy && styles.disabled,
      ]}
    >
      {large ? null : <Reach x={2} y={2} />}
      {busy ? (
        <Spinner color={textColor[kind]} />
      ) : icon ? (
        <Icon name={icon} size={16} color={textColor[kind]} />
      ) : null}
      <Text
        variant={large ? 'action' : 'label'}
        color={textColor[kind]}
        numberOfLines={lines}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A square button. `label` is read by screen readers and not shown. */
export function IconButton({
  label,
  icon,
  kind = 'outline',
  size = 'small',
  disabled,
  ...props
}: IconButtonProps) {
  const frame = useFrame(kind);
  const side = { small: 40, field: touch, large: 52 }[size];
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      hitSlop={size === 'small' ? 2 : 0}
      {...props}
      style={({ pressed }) => [
        styles.base,
        frame,
        { width: side, height: side },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {size === 'small' ? <Reach x={2} y={2} /> : null}
      <Icon name={icon} size={size === 'large' ? 22 : 18} color={textColor[kind]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  grow: { flex: 1 },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});
