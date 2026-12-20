import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space, touch, type Palette } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Kind = 'primary' | 'strong' | 'outline' | 'quiet';

interface BaseProps extends Omit<PressableProps, 'children' | 'style'> {
  kind?: Kind;
  size?: 'small' | 'large';
}
type ButtonProps = BaseProps & { label: string; icon?: IconName; grow?: boolean };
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
  disabled,
  ...props
}: ButtonProps) {
  const frame = useFrame(kind);
  const large = size === 'large';
  return (
    <Pressable
      role="button"
      disabled={disabled}
      hitSlop={large ? 0 : 2}
      {...props}
      style={({ pressed }) => [
        styles.base,
        frame,
        { height: large ? 52 : 40, paddingHorizontal: large ? space.xl : 14 },
        grow && styles.grow,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={textColor[kind]} /> : null}
      <Text variant={large ? 'action' : 'label'} color={textColor[kind]} numberOfLines={1}>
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
  grow: { flex: 1 },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});
