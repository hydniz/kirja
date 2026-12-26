/** Shared links, texts and photos open the import. Every other address stays as it is. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  // The time makes a second share a new address, also while the import is still open.
  return /^kirja:\/\/expo-sharing\b/.test(path) ? `/recipe/import?shared=${Date.now()}` : path;
}
