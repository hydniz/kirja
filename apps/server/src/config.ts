import { registrationModeSchema } from '@kirja/contracts';
import { z } from 'zod';

const EXAMPLE_SECRET = 'replace-me-with-the-output-of-openssl-rand-hex-32';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Compose passes unset variables as empty strings, which should mean "use the default". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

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
  AI_PROVIDER: optional(
    z.enum(['anthropic', 'openai', 'openai-compatible', 'none']).default('none'),
  ),
});

export type Config = z.infer<typeof envSchema>;

export class ConfigError extends Error {}

/** Throws with every problem at once, so a self-hoster does not fix them one restart at a time. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new ConfigError(`Invalid configuration\n${problems.join('\n')}`);
}
