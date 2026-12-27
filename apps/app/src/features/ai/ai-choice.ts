import { ALL_AI_FEATURES, aiGroups, isAiGroupOn, type AiGroup } from '@kirja/contracts';

/** Turns everything on or off. The groups that were off before are off again afterwards. */
export const withAi = (disabled: readonly string[], isOn: boolean): string[] => {
  const groups = disabled.filter((entry) => entry !== ALL_AI_FEATURES);
  return isOn ? groups : [ALL_AI_FEATURES, ...groups];
};

/** Turns one group on or off. Without the last one everything is off, and on again as a whole. */
export function withAiGroup(disabled: readonly string[], group: AiGroup, isOn: boolean): string[] {
  const others = disabled.filter((entry) => entry !== group);
  const next = isOn ? others : [...others, group];
  return aiGroups.some((each) => isAiGroupOn(next, each)) ? next : [ALL_AI_FEATURES];
}
