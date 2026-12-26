import { ActivityIndicator } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme/theme';
import type { Palette } from '@/theme/tokens';
import { Icon } from './Icon';

/** Shows that something is being worked on. A still hourglass for people who avoid motion. */
export function Spinner({ color = 'inkMuted' }: { color?: keyof Palette }) {
  const { colors } = useTheme();
  if (useReducedMotion()) return <Icon name="hourglass" size={16} color={color} />;
  return <ActivityIndicator size={16} color={colors[color]} aria-hidden />;
}
