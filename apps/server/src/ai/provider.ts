import type { z } from 'zod';

/** A part of what the model reads: text, or a photo as JPEG. */
export type Part = { type: 'text'; text: string } | { type: 'image'; jpeg: Uint8Array };

export interface AiRequest<T> {
  system: string;
  parts: Part[];
  schema: z.ZodType<T>;
  /** The cheap model, for small tasks such as catalog entries. */
  fast?: boolean;
}

export interface AiAnswer {
  /** The answer as parsed JSON, not yet checked against the schema. */
  value: unknown;
  model: string;
}

/** One provider: sends a request and returns JSON that should match the schema. */
export interface AiProvider {
  ask(request: AiRequest<unknown>, retryNote?: string): Promise<AiAnswer>;
}

/** Stable codes, the app translates them. */
export type AiErrorCode =
  | 'ai_unavailable'
  | 'ai_busy'
  | 'ai_key'
  | 'ai_failed'
  | 'ai_refused'
  | 'ai_limit'
  | 'page_unreachable'
  | 'no_recipe_found';

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Asks and checks the answer. A wrong answer gets one retry with the validation error,
 * as most mistakes of models are fixed when they are pointed out.
 */
export async function askChecked<T>(
  provider: AiProvider,
  request: AiRequest<T>,
): Promise<{ value: T; model: string }> {
  let note: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await provider.ask(request as AiRequest<unknown>, note);
    const checked = request.schema.safeParse(answer.value);
    if (checked.success) return { value: checked.data, model: answer.model };
    note = checked.error.issues
      .slice(0, 10)
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
  }
  throw new AiError('ai_failed', 'The answer did not match the schema twice');
}
