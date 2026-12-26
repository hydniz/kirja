import { z } from 'zod';

/** Takes a PDF as the body and answers with its pages as pictures. Nothing is kept. */
export const PDF_PATH = '/api/pdf-pages';
/** Most pages that are read from one file. */
export const MAX_PDF_PAGES = 24;
export const MAX_PDF_MB = 40;

export const pdfPagesSchema = z.object({
  pages: z.array(z.base64()).max(MAX_PDF_PAGES).describe('JPEG pictures in the order of the file'),
  total: z.number().int().describe('Pages of the file, which can be more than were read'),
});
export type PdfPages = z.infer<typeof pdfPagesSchema>;
