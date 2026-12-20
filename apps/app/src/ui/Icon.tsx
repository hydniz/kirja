import type { ReactNode } from 'react';
import { Circle, Path, Rect, Svg } from 'react-native-svg';
import { useTheme } from '@/theme/theme';
import type { Palette } from '@/theme/tokens';

/** Line icons on a 24 px grid, taken from the design draft so that all of them share one hand. */
const icons = {
  back: <Path d="m15 6-6 6 6 6" />,
  check: <Path d="m5 12 5 5 9-10" />,
  chevronDown: <Path d="m6 9 6 6 6-6" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  pantry: (
    <>
      <Rect x="5" y="3" width="14" height="18" rx="1.5" />
      <Path d="M5 10h14M9 6.5h2M9 13.5h2" />
    </>
  ),
  person: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </>
  ),
  plan: (
    <>
      <Rect x="4" y="5" width="16" height="15" rx="1.5" />
      <Path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  home: <Path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  people: (
    <>
      <Circle cx="9" cy="8.5" r="3.5" />
      <Path d="M2.5 20c1-3.6 3.6-5.2 6.5-5.2s5.5 1.6 6.5 5.2M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 15.3c1.8.8 3 2.3 3.5 4.7" />
    </>
  ),
  minus: <Path d="M5 12h14" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  recipes: (
    <>
      <Path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <Path d="M13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z" />
    </>
  ),
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="m20 20-4-4" />
    </>
  ),
  shopping: (
    <>
      <Path d="M9 6h11M9 12h11M9 18h11" />
      <Path d="m3.5 6 1.5 1.5L7 5M3.5 12l1.5 1.5L7 11" />
      <Circle cx="5" cy="18" r="1" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof icons;

export interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof Palette;
}

/** Decorative by default. The control around it carries the accessible name. */
export function Icon({ name, size = 20, color = 'ink' }: IconProps) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors[color]}
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {icons[name]}
    </Svg>
  );
}
