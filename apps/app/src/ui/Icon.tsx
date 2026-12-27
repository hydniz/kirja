import type { ReactNode } from 'react';
import { Circle, Path, Rect, Svg } from 'react-native-svg';
import { useTheme } from '@/theme/theme';
import type { Palette } from '@/theme/tokens';

/** Line icons on a 24 px grid, taken from the design draft so that all of them share one hand. */
const icons = {
  archive: (
    <>
      <Rect x="3.5" y="4.5" width="17" height="4" rx="1" />
      <Path d="M5 8.5v11h14v-11M10 12.5h4" />
    </>
  ),
  back: <Path d="m15 6-6 6 6 6" />,
  barcode: <Path d="M4 6v12M7.5 6v12M10 6v12M13.5 6v12M17 6v12M20 6v12" />,
  bell: <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" />,
  bookmark: <Path d="M6.5 4h11v16L12 16l-5.5 4z" />,
  camera: (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <Circle cx="12" cy="13" r="3.5" />
    </>
  ),
  check: <Path d="m5 12 5 5 9-10" />,
  clock: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 8v4l3 2" />
    </>
  ),
  hand: (
    <Path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2 6-5.5 6-2.6 0-4-1.2-5.2-3.4L4.2 13a1.4 1.4 0 0 1 2.4-1.5L8 13.5" />
  ),
  hourglass: (
    <Path d="M6 4h12M6 20h12M8 4v3c0 2.5 4 3.5 4 5s-4 2.5-4 5v3M16 4v3c0 2.5-4 3.5-4 5s4 2.5 4 5v3" />
  ),
  info: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 11.5V16M12 8.2h.01" />
    </>
  ),
  copy: (
    <>
      <Rect x="8" y="8" width="12" height="12" rx="1.5" />
      <Path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </>
  ),
  document: (
    <>
      <Path d="M6 3.5h8l4 4v13H6z" />
      <Path d="M14 3.5v4h4M9 12h6M9 16h6" />
    </>
  ),
  edit: <Path d="M4 20h4L19 9l-4-4L4 16z" />,
  filter: (
    <>
      <Path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <Circle cx="15" cy="8" r="2" />
      <Circle cx="9" cy="16" r="2" />
    </>
  ),
  forward: <Path d="m9 6 6 6-6 6" />,
  pause: <Path d="M9 6v12M15 6v12" />,
  play: <Path d="M8 5.5v13l10-6.5z" />,
  history: <Path d="M5 12a7 7 0 1 0 2-4.9M5 4v4h4M12 8.5V12l2.5 1.5" />,
  restart: <Path d="M5 12a7 7 0 1 0 2-4.9M5 4v4h4" />,
  rotate: <Path d="M19 12a7 7 0 1 1-2-4.9M19 4v4h-4" />,
  crop: <Path d="M7 3v14h14M3 7h14v14" />,
  link: (
    <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  ),
  grid: (
    <>
      <Rect x="4" y="4" width="7" height="7" rx="1" />
      <Rect x="13" y="4" width="7" height="7" rx="1" />
      <Rect x="4" y="13" width="7" height="7" rx="1" />
      <Rect x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  contrast: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 4v16M12 8h3.8M12 12h8M12 16h6.9" />
    </>
  ),
  grip: <Path d="M5 9h14M5 15h14" />,
  heart: <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  thumbUp: (
    <Path d="M7 11v9H4v-9h3zm0 0 4-7a2 2 0 0 1 2.5 2.4L13 10h5.5a2 2 0 0 1 2 2.4l-1.4 6A2 2 0 0 1 17.2 20H7" />
  ),
  thumbDown: (
    <Path d="M7 13V4H4v9h3zm0 0 4 7a2 2 0 0 0 2.5-2.4L13 14h5.5a2 2 0 0 0 2-2.4l-1.4-6A2 2 0 0 0 17.2 4H7" />
  ),
  image: (
    <>
      <Rect x="4" y="5" width="16" height="14" rx="1.5" />
      <Path d="m4 16 4.5-4.5L13 16l3-3 4 4" />
      <Circle cx="15.5" cy="9" r="1.2" />
    </>
  ),
  lock: (
    <>
      <Rect x="5" y="11" width="14" height="9" rx="1.5" />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  mic: (
    <>
      <Rect x="9" y="3.5" width="6" height="11" rx="3" />
      <Path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </>
  ),
  question: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M9.8 10a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2.9-1.2 1.8M12 16h.01" />
    </>
  ),
  more: <Path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={2.6} />,
  share: <Path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v8h14v-8" />,
  thermometer: <Path d="M10 13.5V5.5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0M12 9v7.5" />,
  trash: <Path d="M4.5 7h15M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />,
  warning: (
    <>
      <Path d="M12 4 3 20h18z" />
      <Path d="M12 10v4M12 17h.01" />
    </>
  ),
  chevronDown: <Path d="m6 9 6 6 6-6" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  pot: (
    <Path d="M5 10.5h14V17a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17zM3 10.5h18M9.5 7.5v-3M14.5 7.5v-3" />
  ),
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
  server: (
    <>
      <Rect x={4} y={4} width={16} height={7} rx={1.5} />
      <Rect x={4} y={13} width={16} height={7} rx={1.5} />
      <Path d="M8 7.5h.01M8 16.5h.01" />
    </>
  ),
  print: <Path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z" />,
  sound: <Path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />,
  shopping: (
    <>
      <Path d="M9 6h11M9 12h11M9 18h11" />
      <Path d="m3.5 6 1.5 1.5L7 5M3.5 12l1.5 1.5L7 11" />
      <Circle cx="5" cy="18" r="1" />
    </>
  ),
} satisfies Record<string, ReactNode>;

/** Filled shapes, used for ratings and the best version. */
const starShape = 'm12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z';

export type IconName = keyof typeof icons | 'star' | 'starOutline';

export interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof Palette;
}

/** Decorative by default. The control around it carries the accessible name. */
export function Icon({ name, size: drawn = 20, color = 'ink' }: IconProps) {
  const { colors, scale } = useTheme();
  const size = Math.round(drawn * scale);
  if (name === 'star' || name === 'starOutline') {
    const filled = name === 'star';
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <Path
          d={starShape}
          fill={filled ? colors[color] : 'none'}
          stroke={filled ? undefined : colors[color]}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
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
