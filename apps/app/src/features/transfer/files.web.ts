import { EXPORT_PATH, type ApiClient } from '@/data/api-client';
import type { ImportResult } from '@kirja/contracts';

/** The browser loads the file itself, so its size does not matter to the app. */
export async function exportData(api: ApiClient): Promise<void> {
  const { url } = await api.transferSource(EXPORT_PATH);
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  link.click();
}

export type ChosenFile = File;

/** Null when nobody chose one. */
export function chooseFile(): Promise<ChosenFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export const importData = (
  api: ApiClient,
  file: ChosenFile,
  householdId: string,
): Promise<ImportResult> => api.importFile(file, householdId);
