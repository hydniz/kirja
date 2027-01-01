import { z } from 'zod';

/** Bumped whenever a client of the previous version could no longer talk to the server. */
export const API_VERSION = 1;

export const registrationModeSchema = z
  .enum(['invite', 'open', 'closed'])
  .describe('Who may create an account: people with an invite, everyone, or nobody');
export type RegistrationMode = z.infer<typeof registrationModeSchema>;

export const featuresSchema = z.object({
  ai: z.boolean().describe('An AI provider is configured'),
  aiPhotoImport: z.boolean().describe('Recipes can be read from photos'),
  pdfImport: z.boolean().optional().describe('Recipes can be read from PDF files'),
  aiVariants: z.boolean().describe('Recipe variants can be drafted by AI'),
  aiNutrition: z.boolean().describe('Nutrition can be estimated by AI'),
  urlImport: z
    .boolean()
    .describe('Recipes can be read from web pages. Without AI only from pages with recipe data'),
  registration: registrationModeSchema,
  apiKeys: z.boolean().optional().describe('People can make keys for the public API'),
});

export const metaResponseSchema = z.object({
  name: z.string().describe('Display name of this server, chosen by the person hosting it'),
  version: z.string().describe('Server version (semver)'),
  apiVersion: z.number().int().describe('Version of the HTTP API'),
  features: featuresSchema.describe('What this server offers'),
  minClientVersion: z.string().describe('Oldest app version that works with this server'),
});
export type MetaResponse = z.infer<typeof metaResponseSchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok').describe('Present only when the server can handle requests'),
});
