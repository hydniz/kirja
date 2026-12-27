import { ALL_AI_FEATURES, api, featuresSchema, type MetaResponse } from '@kirja/contracts';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { useSettings, type UserSettings } from '@/features/settings/use-settings';
import { readPreference, writePreference } from '@/lib/preferences';

type Features = MetaResponse['features'];
const KEY = 'server:features';

function read(): Features | null {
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
export function useServerOffer(): Features | null {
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

export const wantsAi = (isOn: boolean): string[] => (isOn ? [] : [ALL_AI_FEATURES]);
export const isAiWanted = ({ disabledAiFeatures }: Pick<UserSettings, 'disabledAiFeatures'>) =>
  !disabledAiFeatures.includes(ALL_AI_FEATURES);

/** Known before the settings are read, so that nothing flickers and no task slips through. */
const UNWANTED = 'aiUnwanted';

/** What the server offers and the person wants. */
export function useServerFeatures(): Features | null {
  const offer = useServerOffer();
  const settings = useSettings();
  const isWanted = settings ? isAiWanted(settings) : readPreference(UNWANTED) !== 'yes';
  const isKnown = settings !== undefined;
  useEffect(() => {
    if (isKnown) writePreference(UNWANTED, isWanted ? '' : 'yes');
  }, [isKnown, isWanted]);
  return useMemo(
    () =>
      offer && !isWanted
        ? {
            ...offer,
            ai: false,
            aiPhotoImport: false,
            pdfImport: false,
            aiVariants: false,
            aiNutrition: false,
          }
        : offer,
    [offer, isWanted],
  );
}
