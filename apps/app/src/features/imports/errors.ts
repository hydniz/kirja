const errorCodes = [
  'ai_unavailable',
  'ai_failed',
  'ai_refused',
  'ai_limit',
  'page_unreachable',
  'no_recipe_found',
  'upload_failed',
] as const;

/** Text for what went wrong while reading. */
export const readErrorKey = (error: string | null) =>
  `import.errors.${errorCodes.find((known) => known === error) ?? 'ai_failed'}` as const;
