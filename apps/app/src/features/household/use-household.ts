import type { Entities, Row } from '@kirja/contracts';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useUser } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';

export type Household = Row<Entities['households']>;
export type Member = Row<Entities['householdMembers']>;
export type Taster = Row<Entities['tasters']>;

export function useHouseholds(): Household[] | undefined {
  const { households } = tables;
  return useLive(['households'], (orm) =>
    orm.select().from(households).where(isNull(households.deletedAt)).orderBy(asc(households.id)),
  );
}

/** The household that plan, shopping and pantry show at the moment. */
export function useActiveHousehold(): Household | undefined {
  const all = useHouseholds();
  const settings = useSettings();
  if (!all || !settings) return undefined;
  return all.find((household) => household.id === settings.activeHouseholdId) ?? all[0];
}

export function useMembers(householdId: string): Member[] | undefined {
  const { householdMembers } = tables;
  return useLive(['members', householdId], (orm) =>
    orm
      .select()
      .from(householdMembers)
      .where(and(eq(householdMembers.householdId, householdId), isNull(householdMembers.deletedAt)))
      .orderBy(asc(householdMembers.createdAt)),
  );
}

export function useIsOwner(members: Member[] | undefined): boolean {
  const { id } = useUser();
  return members?.some((member) => member.userId === id && member.role === 'owner') ?? false;
}

export function useTasters(householdId: string): Taster[] | undefined {
  const { tasters } = tables;
  return useLive(['tasters', householdId], (orm) =>
    orm
      .select()
      .from(tasters)
      .where(and(eq(tasters.householdId, householdId), isNull(tasters.deletedAt)))
      .orderBy(asc(tasters.createdAt)),
  );
}
