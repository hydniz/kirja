import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { canHover } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, IconButton, moveItem, SortableList, useWideLayout, type InputHandle } from '@/ui';
import type { Span } from './highlight';
import { RichInput } from './RichInput';

interface Row {
  id: string;
  text: string;
}

interface LineEditorProps<T extends Row> {
  rows: readonly T[];
  onChange: (rows: T[]) => void;
  /** A row with another text. */
  write: (row: T, text: string) => T;
  /** Rows for text that was pasted or follows a line break. */
  create: (text: string) => T;
  spansOf: (row: T) => Span[];
  labelOf: (index: number, row: T) => string;
  placeholder: string | ((row: T) => string);
  /** Button under the list that adds an empty row. */
  addLabel: string;
  /** A second button there, for rows of another kind. The first new row is edited next. */
  addMore?: { label: string; create: () => T[] };
  /** Name of the delete button of a row. */
  removeLabel: (index: number) => string;
  isBold?: (row: T) => boolean;
  before?: (row: T, index: number) => ReactNode;
  after?: (row: T) => ReactNode;
  onBlur?: (row: T) => void;
  /** Under the row that is or was last being edited. */
  below?: (row: T, onChange: (text: string) => void) => ReactNode;
}

/**
 * A list that feels like a text: a line break starts the next row, deleting an empty row goes back
 * to the one before, and pasted text becomes one row per line.
 */
export function LineEditor<T extends Row>(props: LineEditorProps<T>) {
  const { rows, onChange, write, create } = props;
  const { colors, display } = useTheme();
  const isWide = useWideLayout();
  // On phones the text needs the whole width, so the buttons go below the row that is edited.
  const isBeside = isWide || display.calm;
  // Stays when the field is left, otherwise what is below would be gone before it is pressed.
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const inputs = useRef(new Map<string, InputHandle>());
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted.current) return;
    const input = inputs.current.get(wanted.current);
    if (!input) return;
    wanted.current = null;
    input.focus();
  });

  function type(index: number, text: string) {
    const row = rows[index]!;
    if (!/[\r\n]/.test(text)) return onChange(replace(index, [write(row, text)]));
    const [first = '', ...rest] = text.split(/\r\n|\r|\n/);
    const added = rest.filter((line, i) => line.trim() !== '' || i === rest.length - 1);
    // A line break in an empty row would only add another empty one.
    if (text.trim() === '') return;
    const created = added.map((line) => create(line.trim()));
    wanted.current = created.at(-1)?.id ?? null;
    onChange(replace(index, [write(row, first), ...created]));
  }
  const replace = (index: number, next: T[]) => [
    ...rows.slice(0, index),
    ...next,
    ...rows.slice(index + 1),
  ];

  return (
    <View style={styles.list}>
      <SortableList
        items={rows}
        keyOf={(row) => row.id}
        onMove={(from, to) => onChange(moveItem(rows, from, to))}
        renderItem={(row, handle, index) => {
          const isShown = display.calm || row.id === activeId || row.id === hoveredId;
          const tools = (
            <>
              {props.after?.(row)}
              <View style={styles.button}>
                <IconButton
                  kind="quiet"
                  icon="trash"
                  label={props.removeLabel(index)}
                  onPress={() => onChange(rows.length === 1 ? [create('')] : replace(index, []))}
                />
              </View>
              {handle}
            </>
          );
          return (
            <View
              onPointerEnter={() => setHoveredId(row.id)}
              onPointerLeave={() => setHoveredId(null)}
              onFocus={() => setActiveId(row.id)}
              style={[styles.item, { borderBottomColor: colors.rowLine }]}
            >
              <View style={styles.row}>
                {props.before?.(row, index)}
                <RichInput
                  ref={(input) => {
                    if (input) inputs.current.set(row.id, input);
                    else inputs.current.delete(row.id);
                  }}
                  label={props.labelOf(index, row)}
                  value={row.text}
                  spans={props.spansOf(row)}
                  bold={props.isBold?.(row)}
                  placeholder={
                    typeof props.placeholder === 'string'
                      ? props.placeholder
                      : props.placeholder(row)
                  }
                  onChangeText={(text) => type(index, text)}
                  onBlur={() => props.onBlur?.(row)}
                  onKeyPress={({ nativeEvent }) => {
                    if (nativeEvent.key !== 'Backspace' || row.text !== '' || rows.length === 1)
                      return;
                    wanted.current = rows[index === 0 ? 1 : index - 1]!.id;
                    onChange(replace(index, []));
                  }}
                />
                {isBeside ? (
                  <View
                    style={[
                      styles.tools,
                      !isShown && styles.hidden,
                      // Nobody should delete a row by tapping where nothing can be seen.
                      !isShown && !canHover && styles.untouchable,
                    ]}
                  >
                    {tools}
                  </View>
                ) : null}
              </View>
              {!isBeside && isShown ? (
                <View style={[styles.tools, styles.under]}>{tools}</View>
              ) : null}
              {row.id === activeId
                ? props.below?.(row, (text) => {
                    wanted.current = row.id;
                    onChange(replace(index, [write(row, text)]));
                  })
                : null}
            </View>
          );
        }}
      />
      <View style={styles.add}>
        <Button
          icon="plus"
          label={props.addLabel}
          onPress={() => {
            const row = create('');
            wanted.current = row.id;
            onChange([...rows, row]);
          }}
        />
        {props.addMore ? (
          <Button
            icon="plus"
            label={props.addMore.label}
            onPress={() => {
              const added = props.addMore!.create();
              wanted.current = added[0]?.id ?? null;
              onChange([...rows, ...added]);
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  add: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { paddingTop: 2 },
  item: { borderBottomWidth: 1 },
  tools: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  under: { justifyContent: 'flex-end', marginTop: -space.sm },
  hidden: { opacity: 0 },
  untouchable: { pointerEvents: 'none' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    minHeight: 44,
  },
});
