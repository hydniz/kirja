import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { z } from 'zod';
import { AiError, type AiAnswer, type AiProvider, type AiRequest, type Part } from './provider';

interface Settings {
  apiKey: string;
  baseUrl?: string;
  model: string;
  fastModel: string;
}

/** Claude models through the official SDK, with the answer constrained to the JSON schema. */
export class AnthropicProvider implements AiProvider {
  private readonly client: Anthropic;

  constructor(private readonly settings: Settings) {
    this.client = new Anthropic({
      apiKey: settings.apiKey,
      ...(settings.baseUrl ? { baseURL: settings.baseUrl } : {}),
      maxRetries: 2,
      timeout: 5 * 60 * 1000,
    });
  }

  async ask(request: AiRequest<unknown>, retryNote?: string): Promise<AiAnswer> {
    const model = request.fast ? this.settings.fastModel : this.settings.model;
    const content: Anthropic.Beta.BetaContentBlockParam[] = request.parts.map(toBlock);
    if (retryNote) {
      content.push({
        type: 'text',
        text: `Your previous answer did not match the schema:\n${retryNote}\nAnswer again.`,
      });
    }
    try {
      // Current Claude models may decline a request their safeguards flag by mistake. The
      // server then retries on a fitting model within the same call.
      const fallback = FALLBACK_MODELS.test(model);
      const response = await this.client.beta.messages.create({
        ...(fallback
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
        model,
        max_tokens: 16000,
        system: request.system,
        messages: [{ role: 'user', content }],
        output_config: {
          effort: request.fast ? 'low' : 'medium',
          format: jsonSchemaOutputFormat(
            z.toJSONSchema(request.schema, { target: 'draft-7' }) as never,
          ),
        },
      });
      const { usage } = response;
      request.onUse?.({
        model,
        inputTokens:
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
        isEstimate: false,
      });
      if (response.stop_reason === 'refusal') {
        throw new AiError('ai_refused', 'The model declined the request');
      }
      const text = response.content
        .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');
      return { value: parseJson(text), model };
    } catch (error) {
      if (error instanceof AiError) throw error;
      if (error instanceof Anthropic.RateLimitError) {
        throw new AiError('ai_busy', 'The provider is busy');
      }
      if (
        error instanceof Anthropic.AuthenticationError ||
        error instanceof Anthropic.PermissionDeniedError
      ) {
        throw new AiError('ai_key', 'The API key was not accepted');
      }
      // A failed connection is an APIError too, only without a status.
      if (error instanceof Anthropic.APIError && error.status !== undefined) {
        if (error.status >= 500) throw new AiError('ai_busy', `Provider answered ${error.status}`);
        throw new AiError('ai_failed', `Provider answered ${error.status}`);
      }
      throw new AiError('ai_unavailable', 'The provider could not be reached');
    }
  }
}

const FALLBACK_MODELS = /^claude-(sonnet-5-5|opus-5|fable-5)/;

function toBlock(part: Part): Anthropic.Beta.BetaContentBlockParam {
  if (part.type === 'text') return { type: 'text', text: part.text };
  return {
    type: 'image',
    source: {
      type: 'base64',
      media_type: 'image/jpeg',
      data: Buffer.from(part.jpeg).toString('base64'),
    },
  };
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Some models wrap the JSON in a code fence.
    const inner = /\{[\s\S]*\}/.exec(text)?.[0];
    if (!inner) return null;
    try {
      return JSON.parse(inner);
    } catch {
      return null;
    }
  }
}
