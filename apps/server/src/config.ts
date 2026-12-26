import { registrationModeSchema } from '@kirja/contracts';
import { z } from 'zod';

const EXAMPLE_SECRET = 'replace-me-with-the-output-of-openssl-rand-hex-32';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Compose passes unset variables as empty strings, which should mean "use the default". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

const repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'must look like owner/name');

const envSchema = z.object({
  PORT: optional(z.coerce.number().int().min(1).max(65535).default(3000)),
  DATABASE_URL: optional(z.string().startsWith('postgres').optional()),
  AUTH_SECRET: z
    .string()
    .min(32, 'must be at least 32 characters long')
    .refine((value) => value !== EXAMPLE_SECRET, 'still has the value from .env.example'),
  PUBLIC_URL: optional(z.url().default('http://localhost:3000')),
  TRUST_PROXY: optional(flag.default(false)),
  SERVER_NAME: optional(z.string().max(60).default('Kirja')),
  REGISTRATION_MODE: optional(registrationModeSchema.default('invite')),
  WEB_ROOT: optional(z.string().optional()),
  MEDIA_ROOT: optional(z.string().default('./data/media')),
  MAX_UPLOAD_MB: optional(z.coerce.number().int().min(1).max(200).default(15)),
  MAX_IMPORT_MB: optional(z.coerce.number().int().min(1).default(2048)),
  COLLECTIONS_ENABLED: optional(flag.default(true)),
  COLLECTION_PATHS: optional(
    z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((folder) => folder.trim())
          .filter(Boolean),
      ),
  ),
  EXCHANGE_RATES: optional(flag.default(true)),
  BARCODE_LOOKUP: optional(flag.default(true)),
  UPDATE_REPOSITORY: optional(repository.optional()),
  /** Set by the published image. A variable of its own, because compose passes empty values. */
  IMAGE_REPOSITORY: optional(repository.optional()),
  NOTIFY_URL: optional(z.url({ protocol: /^https?$/ }).optional()),
  NOTIFY_SERVICE: optional(z.enum(['ntfy', 'gotify', 'discord', 'slack']).default('ntfy')),
  NOTIFY_TOKEN: optional(z.string().optional()),
  NOTIFY_LANGUAGE: optional(z.enum(['de', 'en']).default('en')),
  AI_PROVIDER: optional(
    z.enum(['anthropic', 'openai', 'openai-compatible', 'none']).default('none'),
  ),
  AI_API_KEY: optional(z.string().optional()),
  AI_BASE_URL: optional(z.url({ protocol: /^https?$/ }).optional()),
  AI_MODEL: optional(z.string().optional()),
  AI_MODEL_FAST: optional(z.string().optional()),
  AI_MAX_REQUESTS_PER_USER_PER_DAY: optional(z.coerce.number().int().min(1).default(100)),
});

const DEFAULT_MODELS = { model: 'claude-sonnet-5-5', fast: 'claude-haiku-5-5' };

/** The AI settings that belong together: a key for hosted providers, a model for all but Claude. */
const withAi = envSchema
  .superRefine((env, context) => {
    const problem = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (env.AI_PROVIDER === 'none') return;
    if (env.AI_PROVIDER !== 'openai-compatible' && !env.AI_API_KEY) {
      problem('AI_API_KEY', `is needed for ${env.AI_PROVIDER}`);
    }
    if (env.AI_PROVIDER === 'openai-compatible' && !env.AI_BASE_URL) {
      problem('AI_BASE_URL', 'is needed for openai-compatible');
    }
    if (env.AI_PROVIDER !== 'anthropic' && !env.AI_MODEL) {
      problem('AI_MODEL', `is needed for ${env.AI_PROVIDER}`);
    }
  })
  .transform((env) => ({
    ...env,
    UPDATE_REPOSITORY: env.UPDATE_REPOSITORY ?? env.IMAGE_REPOSITORY,
    AI_MODEL: env.AI_MODEL ?? DEFAULT_MODELS.model,
    // A chosen main model also does the small tasks unless a fast one is named.
    AI_MODEL_FAST: env.AI_MODEL_FAST ?? env.AI_MODEL ?? DEFAULT_MODELS.fast,
  }));

export type Config = z.infer<typeof withAi>;

export class ConfigError extends Error {}

/** Throws with every problem at once, so a self-hoster does not fix them one restart at a time. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = withAi.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new ConfigError(`Invalid configuration\n${problems.join('\n')}`);
}
