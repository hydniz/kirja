import { useEffect } from 'react';
import { syncAlarms } from '@/features/timers/notify';
import { useEstimateQueue } from './estimates';
import { useMeal, useMealView } from './use-meal';

const TEXT_LENGTH = 140;

/** Reminds of the next steps of the meal, whatever screen is open. */
export function MealWatcher() {
  const meal = useMeal();
  const view = useMealView(meal);
  useEstimateQueue();
  const alarms =
    view && meal?.pausedAt === null
      ? view.planned.map(({ key, dish, text, slot }) => ({
          id: key,
          title: dish.title,
          body: text.length > TEXT_LENGTH ? `${text.slice(0, TEXT_LENGTH).trimEnd()}` : text,
          at: slot.start,
        }))
      : [];
  const known = JSON.stringify(alarms);
  useEffect(() => syncAlarms('meal', JSON.parse(known) as typeof alarms), [known]);
  useEffect(() => () => syncAlarms('meal', []), []);
  return null;
}
