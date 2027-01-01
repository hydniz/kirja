import { addDays, daysFrom, monthGrid, startOfWeek } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatDateOnly, formatDayLong, formatMonth, formatWeekday } from '@/lib/format';
import { firstWeekday, useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space, touch } from '@/theme/tokens';
import { IconButton } from './Button';
import { Label } from './Label';
import { Text } from './Text';

export interface DateFieldProps {
  label: string;
  /** YYYY-MM-DD, null for none. */
  value: string | null;
  /** Shown while there is no date. */
  emptyText: string;
  /** The first and the last day that can be chosen. */
  min?: string;
  max?: string;
  /** The date can be changed, but not taken away. */
  isRequired?: boolean;
  onChange: (date: string | null) => void;
}

/** A date that is picked in a small calendar, which opens below. */
export function DateField({
  label,
  value,
  emptyText,
  min,
  max,
  isRequired,
  onChange,
}: DateFieldProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [isOpen, setOpen] = useState(false);
  return (
    <View style={styles.field}>
      <Label text={label} />
      <View style={styles.row}>
        <Pressable
          role="button"
          aria-expanded={isOpen}
          aria-label={`${label}, ${value ? formatDayLong(value) : emptyText}`}
          onPress={() => setOpen(!isOpen)}
          style={[
            styles.box,
            { backgroundColor: colors.surface, borderColor: isOpen ? colors.ink : colors.line },
          ]}
        >
          <Text color={value ? 'ink' : 'inkMuted'}>
            {value ? `${formatDateOnly(value)} ${value.slice(0, 4)}` : emptyText}
          </Text>
        </Pressable>
        {value && !isRequired ? (
          <IconButton
            size="field"
            icon="close"
            label={`${t('common.remove')}, ${label}`}
            caption={t('common.remove')}
            onPress={() => onChange(null)}
          />
        ) : null}
      </View>
      {isOpen ? (
        <Calendar
          value={value}
          min={min}
          max={max}
          onChange={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function Calendar({
  value,
  min,
  max,
  onChange,
}: {
  value: string | null;
  min: string | undefined;
  max: string | undefined;
  onChange: (date: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = useToday();
  const [month, setMonth] = useState(() => `${(value ?? today).slice(0, 7)}-01`);
  const first = firstWeekday();
  return (
    <View style={[styles.calendar, { borderColor: colors.line }]}>
      <View style={styles.row}>
        <IconButton
          kind="quiet"
          icon="back"
          label={t('date.previousMonth')}
          onPress={() => setMonth(`${addDays(month, -1).slice(0, 7)}-01`)}
        />
        <Text variant="bodyBold" style={styles.month} aria-live="polite">
          {formatMonth(month)}
        </Text>
        <IconButton
          kind="quiet"
          icon="forward"
          label={t('date.nextMonth')}
          onPress={() => setMonth(`${addDays(month, 31).slice(0, 7)}-01`)}
        />
      </View>
      <View style={styles.grid}>
        {daysFrom(startOfWeek(today, first), 7).map((date) => (
          <View key={date} style={styles.cell}>
            <Text variant="meta" color="inkMuted">
              {formatWeekday(date)}
            </Text>
          </View>
        ))}
        {monthGrid(month, first).map((date) => {
          const selected = date === value;
          const isOutside = (min !== undefined && date < min) || (max !== undefined && date > max);
          return (
            <Pressable
              key={date}
              role="button"
              aria-label={formatDayLong(date)}
              aria-selected={selected}
              disabled={isOutside}
              onPress={() => onChange(date)}
              style={[
                styles.cell,
                styles.day,
                selected && { backgroundColor: colors.ink },
                isOutside && styles.outside,
              ]}
            >
              <Text
                variant={date === today ? 'bodyBold' : 'body'}
                color={
                  selected
                    ? 'bg'
                    : date === today
                      ? 'accent'
                      : date.slice(0, 7) === month.slice(0, 7)
                        ? 'ink'
                        : 'inkMuted'
                }
              >
                {Number(date.slice(8))}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  box: {
    flex: 1,
    minHeight: touch,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  calendar: { borderWidth: 1, borderRadius: radius.control, padding: space.sm, gap: space.xs },
  month: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  outside: { opacity: 0.4 },
  day: { minHeight: 40, borderRadius: radius.control },
});
