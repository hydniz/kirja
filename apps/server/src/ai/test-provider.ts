import { z } from 'zod';
import { AiError, askChecked, type AiErrorCode, type AiProvider, type TokenUse } from './provider';

const answer = z.object({ sum: z.number() });

/** One short question to the main and the fast model. Nothing of the recipes is sent. */
export async function testProvider(
  provider: AiProvider,
  onUse: (use: TokenUse) => void,
): Promise<{ error: AiErrorCode | null; durationMs: number }> {
  const begin = Date.now();
  const ask = (fast: boolean) =>
    askChecked(provider, {
      system: 'Answer as JSON.',
      parts: [{ type: 'text', text: 'What is 2 plus 3? Put the number into "sum".' }],
      schema: answer,
      fast,
      onUse,
    });
  let error: AiErrorCode | null = null;
  try {
    await ask(true);
    await ask(false);
  } catch (reason) {
    error = reason instanceof AiError ? reason.code : 'ai_failed';
  }
  return { error, durationMs: Date.now() - begin };
}
