/** Structured events on stdout. Never pass addresses, tokens or recipe content. */
export function logEvent(event: string, data: Record<string, string | number | boolean> = {}) {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...data }));
}
