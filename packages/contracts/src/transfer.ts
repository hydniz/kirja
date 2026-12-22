import { z } from 'zod';

/**
 * A full export is a zip with `data.json` and one picture per photo in `media/<id>.jpg`.
 * `GET /api/export` writes it, `POST /api/import` reads it, also on another server.
 */
export const EXPORT_VERSION = 1;

export const exportDataSchema = z.object({
  format: z.literal('kirja-export'),
  version: z.literal(EXPORT_VERSION).describe('Raised when older servers cannot read the file'),
  exportedAt: z.number().describe('Milliseconds since 1970'),
  userId: z.uuid().describe('Who made the export'),
  tables: z
    .record(z.string(), z.array(z.record(z.string(), z.unknown())))
    .describe('Rows by table, see docs/DATA_MODEL.md'),
});
export type ExportData = z.infer<typeof exportDataSchema>;

export const importResultSchema = z.object({
  recipes: z.number().int().describe('Recipes that were added'),
  photos: z.number().int().describe('Photos that were added'),
  entries: z.number().int().describe('Everything that was added, recipes included'),
  existing: z.number().int().describe('Entries that were already there and stayed as they are'),
  failed: z.number().int().describe('Entries and photos the server could not take over'),
});
export type ImportResult = z.infer<typeof importResultSchema>;
