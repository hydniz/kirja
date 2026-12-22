import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { extensions, extendTimer } from '@/features/timers/store';

/** Target of the buttons on a countdown outside the app. Adds the minutes and steps aside. */
export default function TimerLink() {
  const { id, plus } = useLocalSearchParams<{ id?: string; plus?: string }>();
  const { db } = useApp();
  useEffect(() => {
    const minutes = extensions.find((value) => String(value) === plus);
    if (id && minutes) void extendTimer(db, id, minutes);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [db, id, plus]);
  return null;
}
