import type { Entities, Row } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useApp, useUser } from '@/features/session/AppProvider';

export type UserSettings = Row<Entities['userSettings']>;

/** On until someone turns it off. */
export const wantsNutrients = ({ nutrientHints }: UserSettings): boolean => nutrientHints !== false;

export function useSettings(): UserSettings | undefined {
  const { id } = useUser();
  const rows = useLive(['settings', id], (orm) =>
    orm.select().from(tables.userSettings).where(eq(tables.userSettings.id, id)),
  );
  return rows?.[0];
}

export function useChangeSettings() {
  const { db } = useApp();
  const { id } = useUser();
  return (changes: Partial<UserSettings>) =>
    db.write((tx) => tx.update('userSettings', id, changes));
}
