import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

/** A part of a page that stays closed until someone wants to see it. */
export function Collapsed({
  title,
  count,
  action,
  children,
}: {
  title: string;
  /** How much is in it. */
  count: number | string;
  /** Shown while it is open. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <View>
      <View style={styles.head}>
        <Pressable
          role="button"
          aria-expanded={isOpen}
          onPress={() => setOpen(!isOpen)}
          style={styles.toggle}
        >
          <Icon name={isOpen ? 'chevronDown' : 'forward'} size={18} color="inkMuted" />
          <Text variant="overline" color="inkMuted">
            {title}
          </Text>
          <Text variant="small" color="inkMuted">
            {count}
          </Text>
        </Pressable>
        {isOpen ? action : null}
      </View>
      {isOpen ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
});
