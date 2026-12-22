import type { ErrorResponse, ImportResult } from '@kirja/contracts';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { EXPORT_PATH, importPath, RequestError, type ApiClient } from '@/data/api-client';

/** Loads the file to this device and hands it to another app, such as the file manager. */
export async function exportData(api: ApiClient): Promise<void> {
  const { url, headers } = await api.transferSource(EXPORT_PATH);
  const day = new Date().toISOString().slice(0, 10);
  const target = new File(Paths.cache, `kirja-${day}.zip`);
  const file = await File.downloadFileAsync(url, target, { headers, idempotent: true }).catch(() =>
    Promise.reject(new RequestError('offline')),
  );
  try {
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' });
  } finally {
    file.delete();
  }
}

export type ChosenFile = File;

/** Null when nobody chose one. */
export async function chooseFile(): Promise<ChosenFile | null> {
  const { result } = await File.pickFileAsync({
    mimeTypes: ['application/zip', 'application/x-zip-compressed'],
  });
  return result;
}

export async function importData(
  api: ApiClient,
  file: ChosenFile,
  householdId: string,
): Promise<ImportResult> {
  const { url, headers } = await api.transferSource(importPath(householdId));
  const { status, body } = await file
    .upload(url, { headers, mimeType: 'application/zip' })
    .catch(() => Promise.reject(new RequestError('offline')));
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    // Something between us and the server answered, such as a proxy.
    throw new RequestError('offline');
  }
  if (status >= 400) throw new RequestError((answer as ErrorResponse).code);
  return answer as ImportResult;
}
