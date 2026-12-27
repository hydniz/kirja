import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { Reach } from './Reach';
import { Text } from './Text';

export interface TagProps {
  label: string;
  /** `quiet` for origins such as "KI". */
  kind?: 'plain' | 'quiet';
  onPress?: () => void;
}

/** A small word next to a title. */
export function Tag({ label, kind = 'plain', onPress }: TagProps) {
  const { colors } = useTheme();
  const quiet = kind === 'quiet';
  const frame = [styles.tag, { backgroundColor: colors.chip, borderColor: colors.rowLine }];
  const text = (
    <Text variant="meta" color={quiet ? 'inkMuted' : 'ink'} style={quiet && styles.quiet}>
      {label}
    </Text>
  );
  if (!onPress) return <View style={frame}>{text}</View>;
  return (
    <Pressable role="button" hitSlop={12} onPress={onPress} style={frame}>
      <Reach x={6} y={12} />
      {text}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tag: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  quiet: { fontFamily: 'AtkinsonHyperlegibleNext_700Bold', fontSize: 12, lineHeight: 17 },
});
