import { api, type AiResult, type Ingredient } from '@kirja/contracts';
import { ProductCatalog } from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import { useEffect, useEffectEvent, useState } from 'react';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useActiveHousehold } from '@/features/household/use-household';
import { useApp } from '@/features/session/AppProvider';
import { readPreference, writePreference } from '@/lib/preferences';
import { useServerFeatures } from './features';

const TRIED = 'catalog:tried-energy';
/** At most this many per start of the app, so a long import does not use up the daily limit. */
const PER_RUN = 20;
const WAIT_MS = 2000;
const GIVE_UP_MS = 90_000;

let triedThisRun = 0;
let busy = false;

/** Entries nobody has described yet: added by name, nothing known about them. */
const isBlank = (entry: Ingredient) =>
  entry.baseKey === null &&
  entry.origin === null &&
  entry.aisle === 'other' &&
  entry.flags.length === 0 &&
  entry.densityGPerMl === null &&
  entry.pieceWeightG === null;

const nameOf = ({ names }: Ingredient) => names.de ?? names.en ?? names.aliases[0];

const builtIn = new ProductCatalog([], 'en');
/** Own entries without energy, unless the built-in catalog has a typical one for the name. */
const lacksEnergy = (entry: Ingredient) =>
  entry.baseKey === null &&
  entry.energy === null &&
  builtIn.find(nameOf(entry) ?? '').typicalEnergy === null;

function tried(): Set<string> {
  try {
    return new Set(JSON.parse(readPreference(TRIED) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Fills in aisle, conversions and diet flags of ingredients that were added by name, and the energy
 * of all that have none. Runs in the background, writes only what is still empty, and asks about
 * each entry once.
 */
export function CatalogEnricher() {
  const runtime = useApp();
  const features = useServerFeatures();
  const household = useActiveHousehold();
  const householdId = household?.id ?? null;
  const blank = useLive(['catalog-blank', householdId], async (orm) =>
    householdId
      ? (
          await orm
            .select()
            .from(tables.ingredients)
            .where(
              and(
                eq(tables.ingredients.householdId, householdId),
                isNull(tables.ingredients.deletedAt),
              ),
            )
        ).filter((entry) => isBlank(entry) || lacksEnergy(entry))
      : [],
  );
  const enabled = features?.can.ingredients ?? false;

  const describe = useEffectEvent(async (entry: Ingredient) => {
    const name = nameOf(entry);
    const markTried = () => {
      const done = tried();
      done.add(entry.id);
      writePreference(TRIED, JSON.stringify([...done].slice(-2000)));
    };
    if (!name) return markTried();
    let job;
    try {
      job = await runtime.api.call(api.startAiJob, {
        body: {
          task: 'enrich_ingredient',
          input: { name: name.slice(0, 120), language: entry.names.de ? 'de' : 'en' },
        },
      });
    } catch {
      // Offline, busy or over the limit: try again with the next start of the app.
      triedThisRun = PER_RUN;
      return;
    }
    markTried();
    triedThisRun++;
    const until = Date.now() + GIVE_UP_MS;
    let state = job;
    while (state.status === 'queued' || state.status === 'running') {
      if (Date.now() > until) return;
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      state = await runtime.api.call(api.aiJob, { params: { id: job.id } });
    }
    if (state.status !== 'done') return;
    const found = state.result as AiResult<'enrich_ingredient'>;
    await runtime.db.write(async (tx) => {
      const [now] = await tx.orm
        .select()
        .from(tables.ingredients)
        .where(eq(tables.ingredients.id, entry.id));
      if (!now) return;
      const { kcalPer100G: kcal } = found;
      if (kcal !== null && kcal >= 0 && kcal <= 1000 && lacksEnergy(now)) {
        const energy = { kcal: Math.round(kcal), per: 'g' as const, isEstimate: true };
        await tx.update('ingredients', entry.id, { energy });
      }
      // Someone described it meanwhile: their values win.
      if (!isBlank(now)) return;
      await tx.update('ingredients', entry.id, {
        aisle: found.aisle,
        densityGPerMl: found.densityGPerMl && found.densityGPerMl > 0 ? found.densityGPerMl : null,
        pieceWeightG: found.pieceWeightG && found.pieceWeightG > 0 ? found.pieceWeightG : null,
        flags: [...new Set(found.flags)],
        perishability: found.perishability,
        origin: 'ai',
      });
    });
  });

  const [round, setRound] = useState(0);
  const next = blank?.find((entry) => !tried().has(entry.id)) ?? null;
  const nextId = next?.id ?? null;
  useEffect(() => {
    if (!enabled || !next || busy || triedThisRun >= PER_RUN) return;
    // One at a time: the server allows only a few open tasks per person.
    busy = true;
    void describe(next)
      .catch(() => undefined)
      .finally(() => {
        busy = false;
        setRound((value) => value + 1);
      });
    // A new entry or a finished one starts the next round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, nextId, round]);

  return null;
}
