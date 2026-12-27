import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Reach } from './Reach';
import { Text } from './Text';

/**
 * An explanation that only appears when someone asks for it. The button belongs next to the name
 * of what it explains, the text below. Both are null without a text.
 */
export function useHelp(about: string, text?: string): { button: ReactNode; text: ReactNode } {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [isOpen, setOpen] = useState(false);
  if (!text) return { button: null, text: null };
  return {
    button: (
      <Pressable
        role="button"
        aria-label={t('common.helpFor', { name: about })}
        aria-expanded={isOpen}
        hitSlop={6}
        onPress={() => setOpen(!isOpen)}
        style={({ pressed }) => [
          styles.button,
          isOpen && { backgroundColor: colors.chip },
          pressed && styles.pressed,
        ]}
      >
        <Reach x={6} y={6} />
        <Icon name="question" size={18} color={isOpen ? 'ink' : 'inkMuted'} />
      </Pressable>
    ),
    text: isOpen ? (
      <View style={[styles.text, { backgroundColor: colors.chip }]}>
        <Text variant="small">{text}</Text>
      </View>
    ) : null,
  };
}

const styles = StyleSheet.create({
  button: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  pressed: { opacity: 0.6 },
  text: { padding: space.md, borderRadius: radius.control },
});
