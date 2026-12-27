/** Colors, spacing and type from docs/SPEC.md section 9 and the screens in docs/design. */

export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  inkMuted: string;
  line: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  positive: string;
  positiveInk: string;
  positiveSoft: string;
  positiveSoftInk: string;
  warning: string;
  warningSoft: string;
  warningSoftInk: string;
  /** Background of quiet chips such as "KI" or a recorded deviation. */
  chip: string;
  /** Outline of controls that can be added to, drawn dashed. */
  lineStrong: string;
  /** The timer dock is dark in both themes, so it has its own colors. */
  dock: string;
  dockInk: string;
  dockMuted: string;
  dockLine: string;
  dockTrack: string;
  dockUrgent: string;
  backdrop: string;
  /** Around the part of a page that is explained. The page fades, only that part stays clear. */
  shade: string;
  /** Card of an explanation, stands out from the faded page. */
  tip: string;
  /** Behind buttons that float on photos. */
  onPhoto: string;
}

/** Paper tints for dishes without a photo, as background and ink. */
export const placeholderTints = [
  ['#E9D9C4', '#7B5D3C'],
  ['#DCE2CF', '#4F5E39'],
  ['#EBD3C6', '#8E452D'],
  ['#D9DCE6', '#4C5A7A'],
  ['#E3D6CF', '#6E4A3A'],
  ['#E9DFC4', '#6B5722'],
] as const;

export const light: Palette = {
  bg: '#F7F3EC',
  surface: '#FFFDF9',
  ink: '#1F1B16',
  inkMuted: '#6B6258',
  line: '#E4DCCF',
  accent: '#B5462E',
  accentInk: '#FFFFFF',
  accentSoft: '#F7EAE3',
  positive: '#4F6B3A',
  positiveInk: '#FFFFFF',
  positiveSoft: '#E3EAD9',
  positiveSoftInk: '#2F4220',
  warning: '#A86B12',
  warningSoft: '#F4E6CC',
  warningSoftInk: '#6E4608',
  chip: '#EFE7DA',
  lineStrong: '#C9BEAE',
  dock: '#1F1B16',
  dockInk: '#F7F3EC',
  dockMuted: '#CFC5B7',
  dockLine: '#4A423A',
  dockTrack: '#3A332D',
  dockUrgent: '#F0A48F',
  backdrop: 'rgba(31,27,22,0.36)',
  shade: 'rgba(31,27,22,0.64)',
  tip: '#FFFDF9',
  onPhoto: '#FFFDF9',
};

export const dark: Palette = {
  bg: '#161311',
  surface: '#1E1A17',
  ink: '#EFE8DE',
  inkMuted: '#A39889',
  line: '#2E2823',
  accent: '#D9694F',
  // White on this accent misses AA, so buttons carry dark text here.
  accentInk: '#161311',
  accentSoft: '#2E1D18',
  positive: '#8DA872',
  positiveInk: '#161311',
  positiveSoft: '#263020',
  positiveSoftInk: '#C9D9B6',
  warning: '#D9A441',
  warningSoft: '#352A15',
  warningSoftInk: '#EBCB8B',
  chip: '#2A2420',
  lineStrong: '#51483F',
  dock: '#2A2420',
  dockInk: '#F7F3EC',
  dockMuted: '#CFC5B7',
  dockLine: '#5A5047',
  dockTrack: '#453C35',
  dockUrgent: '#F0A48F',
  backdrop: 'rgba(0,0,0,0.56)',
  shade: 'rgba(14,12,11,0.8)',
  tip: '#2F2823',
  onPhoto: '#1E1A17',
};

/** What the setting for more contrast changes. Texts reach 7 to 1, outlines 3 to 1. */
export const lightContrast: Palette = {
  ...light,
  ink: '#0F0C09',
  inkMuted: '#443D35',
  line: '#8C8273',
  lineStrong: '#6B6258',
  accent: '#8E2F1B',
  positive: '#364D25',
  warningSoftInk: '#553505',
  dockMuted: '#EFE7DA',
  dockLine: '#8C8273',
};
export const darkContrast: Palette = {
  ...dark,
  ink: '#FFFFFF',
  inkMuted: '#D8CFC2',
  line: '#7D7266',
  lineStrong: '#A39889',
  accent: '#F0907A',
  positive: '#B4CE9A',
  dockMuted: '#EFE7DA',
  dockLine: '#8C8273',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
export const radius = { control: 6, sheet: 10 } as const;
/** Smallest comfortable touch target. Smaller looking controls extend it with hitSlop. */
export const touch = 44;
/** From this width on there is a sidebar. */
export const wideLayout = 820;
/** From this width on lists sit next to their detail. */
export const splitLayout = 1100;

export const fonts = {
  serif: 'Newsreader_400Regular',
  serifMedium: 'Newsreader_500Medium',
  body: 'AtkinsonHyperlegibleNext_400Regular',
  bodyMedium: 'AtkinsonHyperlegibleNext_500Medium',
  bodyBold: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.serifMedium, fontSize: 32, lineHeight: 36, letterSpacing: -0.3 },
  title: { fontFamily: fonts.serifMedium, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.serifMedium, fontSize: 22, lineHeight: 28 },
  listTitle: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 23 },
  step: { fontFamily: fonts.body, fontSize: 26, lineHeight: 36 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyBold: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23 },
  action: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 22 },
  label: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19 },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17 },
  overline: {
    fontFamily: fonts.bodyBold,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
} as const;
export type TypeVariant = keyof typeof type;
