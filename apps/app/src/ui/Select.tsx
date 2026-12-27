import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { isWeb } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space, touch } from '@/theme/tokens';
import { Icon } from './Icon';
import { Label } from './Label';
import { Text } from './Text';

export interface SelectProps<T extends string | null> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  help?: string;
}

/** Shows half of the next row, so that it is clear that there are more. */
const LIST_HEIGHT = touch * 5.5;

/** One choice out of many. Only the chosen one is shown, the others open below. */
export function Select<T extends string | null>({
  label,
  value,
  options,
  onChange,
  help,
}: SelectProps<T>) {
  const { colors } = useTheme();
  const [isOpen, setOpen] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null);
  const rows = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const chosen = options.findIndex((option) => option.value === value);
  const start = Math.max(chosen, 0);

  // Only when it opens. With a keyboard the choice begins at the current one.
  useEffect(() => {
    if (isOpen && isWeb) rows.current[start]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function close() {
    setOpen(false);
    if (isWeb) box.current?.focus();
  }

  /** Dialogs close when Escape is let go, here only the list does. */
  function onKeyUp(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    close();
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const at = rows.current.findIndex((row) => (row as unknown) === document.activeElement);
    rows.current[Math.min(Math.max(at + step, 0), options.length - 1)]?.focus();
  }

  return (
    <View
      style={styles.field}
      // @ts-expect-error onKeyUp exists on the web only
      onKeyUp={onKeyUp}
    >
      <Label text={label} help={help} />
      <Pressable
        ref={box}
        role="button"
        aria-label={`${label}, ${options[chosen]?.label ?? ''}`}
        aria-expanded={isOpen}
        onPress={() => setOpen(!isOpen)}
        style={[
          styles.box,
          { backgroundColor: colors.surface, borderColor: isOpen ? colors.ink : colors.line },
        ]}
      >
        <Text numberOfLines={1} style={styles.grow}>
          {options[chosen]?.label ?? ''}
        </Text>
        <View style={isOpen && styles.turned}>
          <Icon name="chevronDown" size={18} color="inkMuted" />
        </View>
      </Pressable>
      {isOpen ? (
        <View
          // Only browsers know this role.
          role={isWeb ? ('listbox' as 'list') : undefined}
          aria-label={label}
          // @ts-expect-error onKeyDown exists on the web only
          onKeyDown={onKeyDown}
          style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}
        >
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            contentOffset={{ x: 0, y: Math.max(start - 2, 0) * touch }}
            style={styles.scroll}
          >
            {options.map((option, index) => {
              const selected = index === chosen;
              return (
                <Pressable
                  key={option.value ?? ''}
                  ref={(row) => {
                    rows.current[index] = row;
                  }}
                  role="option"
                  aria-selected={selected}
                  onPress={() => {
                    onChange(option.value);
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && { borderTopWidth: 1, borderTopColor: colors.rowLine },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text variant={selected ? 'bodyBold' : 'body'} style={styles.grow}>
                    {option.label}
                  </Text>
                  {selected ? <Icon name="check" size={18} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  grow: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  turned: { transform: [{ rotate: '180deg' }] },
  list: { borderWidth: 1, borderRadius: radius.control, overflow: 'hidden' },
  scroll: { maxHeight: LIST_HEIGHT },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: touch, paddingHorizontal: 14 },
  pressed: { opacity: 0.6 },
});
