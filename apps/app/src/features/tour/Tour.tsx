import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useState, type ComponentType, type ReactNode } from 'react';
import { useServerFeatures } from '@/features/ai/features';
import { useUser } from '@/features/session/AppProvider';
import { isDialogOpen } from '@/lib/open-dialogs';
import { useSimpleView } from '@/theme/theme';
import { shellSpots, Spots, SpotsContext } from '@/ui';
import { useTips } from './seen';
import { TourOverlay } from './TourOverlay';
import { tipsOf, type PageTip, type TourPage } from './tours';

/** The page settles first, and nobody is stopped who only passes through. */
const START_AFTER = 600;
/** Parts whose content is still loading are given this many more looks. */
const LOOKS = 8;
const LOOK_AGAIN_AFTER = 400;
/** While a dialog or the tour of another page is open. */
const TRY_AGAIN_AFTER = 1000;

// On wide screens two pages are open at once, they explain themselves one after the other.
let isRunning = false;

/** Explains a page when someone opens it for the first time, and later what is new on it. */
export function Tour({ page, children }: { page: TourPage; children: ReactNode }) {
  const [spots] = useState(() => new Spots(shellSpots));
  return (
    <SpotsContext value={spots}>
      {children}
      {useIsFocused() ? <Guide page={page} spots={spots} /> : null}
    </SpotsContext>
  );
}

/** The same around a whole page. */
export const withTour = (page: TourPage, Page: ComponentType) =>
  function PageWithTour() {
    return (
      <Tour page={page}>
        <Page />
      </Tour>
    );
  };

function Guide({ page, spots }: { page: TourPage; spots: Spots }) {
  const { isAdmin } = useUser();
  const features = useServerFeatures();
  const { seen, isOff, markSeen } = useTips();
  // The tours talk about buttons the simple view leaves out.
  const isSimple = useSimpleView();
  const [shown, setShown] = useState<PageTip[] | null>(null);

  // What the server or the role does not offer stays unread and is explained once it does.
  const unread =
    seen && !isOff && !isSimple
      ? tipsOf(page).filter(
          ({ key, needs }) =>
            !seen.has(key) &&
            (needs === undefined || (needs === 'admin' ? isAdmin : features?.can[needs])),
        )
      : [];

  const findPresent = useEffectEvent(async () => {
    const found = await Promise.all(
      unread.map(async ({ spot }) => !spot || (await spots.find(spot)) !== null),
    );
    return unread.filter((_, index) => found[index]);
  });

  const keys = unread.map(({ key }) => key).join(' ');
  useEffect(() => {
    if (keys === '') return;
    let isGone = false;
    let looks = 0;
    let before = -1;
    let timer = setTimeout(() => void look(), START_AFTER);
    const again = (ms: number) => {
      timer = setTimeout(() => void look(), ms);
    };
    async function look() {
      if (isRunning || isDialogOpen()) return again(TRY_AGAIN_AFTER);
      const present = await findPresent();
      if (isGone) return;
      if (isRunning || isDialogOpen()) return again(TRY_AGAIN_AFTER);
      // Starts once nothing new appears any more.
      if (present.length > 0 && present.length === before) {
        isRunning = true;
        return setShown(present);
      }
      before = present.length;
      looks += 1;
      if (looks < LOOKS) again(LOOK_AGAIN_AFTER);
    }
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [keys]);

  const isShown = shown !== null;
  useEffect(() => {
    if (!isShown) return;
    return () => {
      isRunning = false;
    };
  }, [isShown]);

  if (!shown) return null;
  return (
    <TourOverlay
      tips={shown}
      spots={spots}
      onDone={() => {
        markSeen(shown.map(({ key }) => key));
        setShown(null);
      }}
    />
  );
}
