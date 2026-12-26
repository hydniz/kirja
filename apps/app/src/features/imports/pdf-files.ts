import { PDF_PATH, pdfPagesSchema, type ErrorResponse } from '@kirja/contracts';
import { File, Paths } from 'expo-file-system';
import { RequestError, type ApiClient } from '@/data/api-client';
import { platform } from '@/lib/platform';

export type PdfFile = File;

/** Empty when nobody chose one. */
export async function choosePdfs(): Promise<PdfFile[]> {
  const { result } = await File.pickFileAsync({
    mimeTypes: ['application/pdf'],
    multipleFiles: true,
  });
  return result ?? [];
}

/** The pages of a PDF as photos on this device. */
export async function readPdf(
  client: ApiClient,
  file: PdfFile,
): Promise<{ uris: string[]; total: number }> {
  const { url, headers } = await client.transferSource(PDF_PATH);
  const { status, body } = await file
    .upload(url, { headers, mimeType: 'application/pdf' })
    .catch(() => Promise.reject(new RequestError('offline')));
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    // Something between us and the server answered, such as a proxy.
    throw new RequestError('offline');
  }
  if (status >= 400) throw new RequestError((answer as ErrorResponse).code);
  const { pages, total } = pdfPagesSchema.parse(answer);
  const uris: string[] = [];
  for (const page of pages) {
    const picture = new File(Paths.cache, `${platform.newId()}.jpg`);
    await picture.write(page, { encoding: 'base64' });
    uris.push(picture.uri);
  }
  return { uris, total };
}
