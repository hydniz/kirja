/** One color per dish, used as dots next to timers and steps. Never carries text. */
const dishColors = ['#B5462E', '#3F7A5C', '#C08A1E', '#4A64A0', '#8C4C80', '#5E7F2A'];

export const dishColor = (key: number) => dishColors[Math.abs(key) % dishColors.length]!;
export const dishColorCount = dishColors.length;
