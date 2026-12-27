import { addDays, bySlot, daysFrom, formatNumber } from '@kirja/core';
import { useTranslation } from 'react-i18next';
import { round } from '@/features/recipes/servings';
import { SendSheet } from '@/features/send/SendSheet';
import { formatDateOnly, formatDayLong } from '@/lib/format';
import type { PlannedMeal } from './use-plan';

interface SendWeekProps {
  open: boolean;
  onClose: () => void;
  week: string;
  meals: readonly PlannedMeal[];
}

/** The week for the fridge door, or for someone who only wants to know what there is to eat. */
export function SendWeek({ open, onClose, week, meals }: SendWeekProps) {
  const { t, i18n } = useTranslation();
  const range = { from: formatDateOnly(week), to: formatDateOnly(addDays(week, 6)) };
  return (
    <SendSheet
      open={open}
      onClose={onClose}
      title={t('plan.send')}
      hint={t('plan.sendHint')}
      list={{
        title: t('plan.sendTitle', { range: t('plan.range', range) }),
        isChecklist: false,
        groups: daysFrom(week, 7).map((date) => ({
          name: formatDayLong(date),
          items: meals
            .filter(({ entry }) => entry.date === date)
            .sort((a, b) => bySlot(a.entry, b.entry))
            .map(({ entry, version }) => {
              const extra = [entry.isLeftoverMeal ? t('plan.leftover') : '', entry.note.trim()];
              const remark = extra.filter(Boolean).join(', ');
              const title = version?.title ?? entry.recipeTitle;
              return {
                label: t(`plan.slots.${entry.slot}`),
                text: remark ? `${title} (${remark})` : title,
                amount: t('recipe.servings', {
                  count: Math.ceil(entry.servings),
                  amount: formatNumber(round(entry.servings), i18n.language, true),
                }),
              };
            }),
        })),
      }}
    />
  );
}
