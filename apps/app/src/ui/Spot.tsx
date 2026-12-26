import { createContext, use, useCallback, type ComponentRef, type ReactNode } from 'react';
import { Dimensions, View, type ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { isWeb } from '@/lib/platform';

type Native = ComponentRef<typeof View>;
type Scroller = ComponentRef<typeof ScrollView>;
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Null for what is not on the screen, such as a page behind the current one. */
export const measure = (view: Native): Promise<Rect | null> =>
  new Promise((resolve) => {
    view.measureInWindow((x, y, width, height) =>
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null),
    );
  });

/** The parts of a page that a tour can point at. */
export class Spots {
  private readonly views = new Map<string, Set<Native>>();
  private scroller: Scroller | null = null;

  constructor(private readonly around: Spots | null = null) {}

  add(name: string, view: Native): () => void {
    const views = this.views.get(name) ?? new Set();
    this.views.set(name, views.add(view));
    return () => void views.delete(view);
  }

  readonly setScroller = (view: Scroller | null) => {
    this.scroller = view;
  };

  /** The one that can be seen, there can be the same page further down the stack. */
  async find(name: string): Promise<{ view: Native; rect: Rect } | null> {
    for (const view of this.views.get(name) ?? []) {
      const rect = await measure(view);
      if (rect) return { view, rect };
    }
    return this.around?.find(name) ?? null;
  }

  /** Scrolls until there is room for a part and an explanation next to it. */
  async reveal(name: string): Promise<void> {
    const found = await this.find(name);
    if (!found) return;
    const { view, rect } = found;
    const { height } = Dimensions.get('window');
    if (rect.y >= height * 0.05 && rect.y + rect.height <= height * 0.95) return;
    if (isWeb) {
      const block = rect.height > height / 2 ? 'start' : 'center';
      (view as unknown as HTMLElement).scrollIntoView({ block, inline: 'nearest' });
      return;
    }
    const { scroller } = this;
    const content = scroller?.getInnerViewRef();
    if (!scroller || !content) return;
    await new Promise<void>((resolve) => {
      view.measureLayout(
        content,
        (_x, y) => {
          scroller.scrollTo({ y: Math.max(0, y - height / 4), animated: false });
          resolve();
        },
        resolve,
      );
    });
  }
}

/** For parts around the pages, such as the navigation. */
export const shellSpots = new Spots();
export const SpotsContext = createContext(shellSpots);

/** The ref for a part that is an element of its own already. */
export function useSpot(name: string) {
  const spots = use(SpotsContext);
  return useCallback(
    (view: Native | null) => (view ? spots.add(name, view) : undefined),
    [spots, name],
  );
}

/** Makes a part of a page known by name, so that the tour of the page can point at it. */
export function Spot({
  name,
  style,
  children,
}: {
  name: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View ref={useSpot(name)} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/** For the scroll view of a page, so that parts further down can be shown. */
export const useSpotScroller = () => use(SpotsContext).setScroller;
