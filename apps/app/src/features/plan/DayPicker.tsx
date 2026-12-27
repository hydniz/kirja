import { addDays, daysFrom, daysUntil, mealSlots, startOfWeek } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import { formatDateOnly, formatDayLong } from '@/lib/format';
import { firstWeekday, useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space, touch } from '@/theme/tokens';
import { Icon, IconButton, Label, Text } from '@/ui';
import { withTitles } from './dishes';
import { loadPlan } from './store';
import { useShopper } from './use-plan';

/** "Diese Woche" above its dates. */
export function WeekTitle({ week }: { week: string }) {
  const { t } = useTranslation();
  const today = useToday();
  const away = daysUntil(week, startOfWeek(today, firstWeekday())) / 7;
  const name = { '-1': t('plan.lastWeek'), '0': t('plan.thisWeek'), '1': t('plan.comingWeek') }[
    String(away)
  ];
  return (
    <View aria-live="polite" style={styles.week}>
      {name ? <Text variant="bodyBold">{name}</Text> : null}
      <Text variant={name ? 'meta' : 'bodyBold'} color={name ? 'inkMuted' : 'ink'}>
        {t('plan.range', { from: formatDateOnly(week), to: formatDateOnly(addDays(week, 6)) })}
      </Text>
    </View>
  );
}

interface DayPickerProps {
  label: string;
  value: readonly string[];
  /** Several days can be chosen. */
  multiple?: boolean;
  /** Opens the week of this day when none is chosen. */
  start?: string;
  onPick: (date: string) => void;
}

/** One week at a time, with what is already planned on every day. */
export function DayPicker({ label, value, multiple, start, onPick }: DayPickerProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = useToday();
  const shopper = useShopper();
  const thisWeek = startOfWeek(today, firstWeekday());
  const [week, setWeek] = useState(() => {
    const first = startOfWeek(value[0] ?? start ?? today, firstWeekday());
    return first > thisWeek ? first : thisWeek;
  });
  const entries = useLive(
    ['weekTitles', shopper?.householdId, shopper?.language, week],
    async (orm) =>
      shopper
        ? withTitles(
            orm,
            await loadPlan(orm, shopper.householdId, week, addDays(week, 6)),
            shopper.language,
          )
        : [],
  );
  const elsewhere = value.filter((date) => date < week || date > addDays(week, 6));
  return (
    <View style={styles.picker}>
      <Label text={label} />
      <View style={[styles.frame, { borderColor: colors.line }]}>
        <View style={styles.head}>
          <IconButton
            kind="quiet"
            icon="back"
            label={t('plan.previousWeek')}
            caption={t('common.previous')}
            disabled={week <= thisWeek}
            onPress={() => setWeek(addDays(week, -7))}
          />
          <WeekTitle week={week} />
          <IconButton
            kind="quiet"
            icon="forward"
            label={t('plan.nextWeek')}
            caption={t('common.next')}
            onPress={() => setWeek(addDays(week, 7))}
          />
        </View>
        <View role={multiple ? 'group' : 'radiogroup'} aria-label={label}>
          {daysFrom(week, 7).map((date) => {
            const selected = value.includes(date);
            const isPast = date < today;
            const ink = selected ? 'bg' : 'ink';
            const planned = (entries ?? []).filter((entry) => entry.date === date);
            const titles = mealSlots
              .flatMap((slot) => {
                const dishes = planned.filter((entry) => entry.slot === slot);
                if (dishes.length === 0) return [];
                const names = dishes.map((entry) => entry.recipeTitle).join(', ');
                return t('plan.atMeal', { meal: t(`plan.slots.${slot}`), dishes: names });
              })
              .join('; ');
            return (
              <Pressable
                key={date}
                role={multiple ? 'checkbox' : 'radio'}
                aria-checked={selected}
                aria-label={[formatDayLong(date), titles].filter(Boolean).join(', ')}
                disabled={isPast}
                onPress={() => onPick(date)}
                style={({ pressed }) => [
                  styles.day,
                  { borderTopColor: colors.line },
                  selected && { backgroundColor: colors.ink },
                  isPast && styles.past,
                  pressed && styles.pressed,
                ]}
              >
                <Text variant={date === today ? 'bodyBold' : 'body'} color={ink}>
                  {date === today
                    ? `${t('plan.today')}, ${formatDayLong(date)}`
                    : formatDayLong(date)}
                </Text>
                <Text
                  variant="meta"
                  color={selected ? 'bg' : 'inkMuted'}
                  numberOfLines={2}
                  style={styles.titles}
                >
                  {titles}
                </Text>
                {selected ? <Icon name="check" size={18} color="bg" /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
      {multiple && elsewhere.length > 0 ? (
        <Text variant="meta" color="inkMuted">
          {t('plan.alsoOn', { days: elsewhere.map(formatDayLong).join('; ') })}
        </Text>
      ) : null}
    </View>
  );
}

interface DayFieldProps {
  label: string;
  value: string;
  onChange: (date: string) => void;
}

/** A single day that opens the week to choose from. */
export function DayField({ label, value, onChange }: DayFieldProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = useToday();
  const [isOpen, setOpen] = useState(false);
  if (isOpen) {
    return (
      <DayPicker
        label={label}
        value={[value]}
        onPick={(date) => {
          onChange(date);
          setOpen(false);
        }}
      />
    );
  }
  const text =
    value === today ? `${t('plan.today')}, ${formatDayLong(value)}` : formatDayLong(value);
  return (
    <View style={styles.picker}>
      <Label text={label} />
      <Pressable
        role="button"
        aria-label={`${label}, ${text}`}
        aria-expanded={false}
        onPress={() => setOpen(true)}
        style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.line }]}
      >
        <Text style={styles.grow}>{text}</Text>
        <Icon name="chevronDown" size={18} color="inkMuted" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  picker: { gap: space.xs },
  frame: { borderWidth: 1, borderRadius: radius.control, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.xs },
  week: { flex: 1, alignItems: 'center' },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch,
    paddingHorizontal: space.md,
    borderTopWidth: 1,
  },
  past: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
  titles: { flex: 1, textAlign: 'right' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.control,
  },
});
