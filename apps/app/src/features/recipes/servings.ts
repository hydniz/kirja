export const round = (value: number) => Math.round(value * 4) / 4;

/** Small numbers of servings change by halves. */
export const stepFor = (servings: number, direction: 1 | -1) =>
  servings > 1 || (servings === 1 && direction === 1) ? 1 : 0.5;
