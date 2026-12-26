import type { ApiClient } from '@/data/api-client';

export type PdfFile = File;

/** Empty when nobody chose one. */
export function choosePdfs(): Promise<PdfFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,application/pdf';
    input.multiple = true;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/** The pages of a PDF as photos on this device. */
export async function readPdf(
  client: ApiClient,
  file: PdfFile,
): Promise<{ uris: string[]; total: number }> {
  const { pages, total } = await client.readPdf(file);
  const uris = pages.map((page) => {
    const bytes = Uint8Array.from(atob(page), (letter) => letter.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  });
  return { uris, total };
}
