import {
  aiGroups,
  api,
  featuresSchema,
  isAiGroupOn,
  type AiGroup,
  type MetaResponse,
} from '@kirja/contracts';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { readPreference, writePreference } from '@/lib/preferences';

type Offer = MetaResponse['features'];
const KEY = 'server:features';

function read(): Offer | null {
  try {
    const parsed = featuresSchema.safeParse(JSON.parse(readPreference(KEY) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

let current = read();
let asked: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => current;

/**
 * What the server offers, remembered on the device so that AI buttons do not flicker or vanish
 * while offline. Asked once per server and app start.
 */
export function useServerOffer(): Offer | null {
  const { api: client } = useApp();
  useEffect(() => {
    if (asked === client.baseUrl) return;
    asked = client.baseUrl;
    client.call(api.meta).then(
      ({ features }) => {
        current = features;
        writePreference(KEY, JSON.stringify(features));
        for (const listener of listeners) listener();
      },
      () => {
        asked = null;
      },
    );
  }, [client]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Known before the settings are read, so that nothing flickers and no task slips through. */
const DISABLED = 'aiDisabled';

/** What the server offers and which parts of it the person wants. */
export type Features = Offer & { can: Record<AiGroup, boolean> };

export function useServerFeatures(): Features | null {
  const offer = useServerOffer();
  const known = useSettings()?.disabledAiFeatures.join();
  const disabled = known ?? readPreference(DISABLED) ?? '';
  useEffect(() => {
    if (known !== undefined) writePreference(DISABLED, known);
  }, [known]);
  return useMemo(() => {
    if (!offer) return null;
    const off = disabled.split(',');
    const isOn = (group: AiGroup) => offer.ai && isAiGroupOn(off, group);
    const can = Object.fromEntries(
      aiGroups.map((group) => [group, isOn(group)]),
    ) as Features['can'];
    return {
      ...offer,
      can,
      ai: aiGroups.some(isOn),
      aiPhotoImport: offer.aiPhotoImport && can.import,
      pdfImport: offer.pdfImport && can.import,
      aiVariants: offer.aiVariants && can.recipes,
      aiNutrition: offer.aiNutrition && can.ingredients,
    };
  }, [offer, disabled]);
}
