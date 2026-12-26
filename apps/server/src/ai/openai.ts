import { z } from 'zod';
import { parseJson } from './anthropic';
import { AiError, type AiAnswer, type AiProvider, type AiRequest } from './provider';

interface Settings {
  apiKey: string;
  baseUrl: string;
  model: string;
  fastModel: string;
  /** OpenAI itself supports strict schemas, compatible servers often only JSON mode. */
  strict: boolean;
}

/** Rough numbers for servers that do not count. */
const guessTokens = (text: string) => Math.ceil(text.length / 4);
const IMAGE_TOKENS = 1500;

/** OpenAI and every server with the same chat completions API, such as Ollama or OpenRouter. */
export class OpenAiProvider implements AiProvider {
  constructor(private readonly settings: Settings) {}

  async ask(request: AiRequest<unknown>, retryNote?: string): Promise<AiAnswer> {
    const { apiKey, baseUrl, strict } = this.settings;
    const model = request.fast ? this.settings.fastModel : this.settings.model;
    const schema = z.toJSONSchema(request.schema, { target: 'draft-7' });
    const content = request.parts.map((part) =>
      part.type === 'text'
        ? { type: 'text', text: part.text }
        : {
            type: 'image_url',
            image_url: {
              url: `data:image/jpeg;base64,${Buffer.from(part.jpeg).toString('base64')}`,
            },
          },
    );
    if (retryNote) {
      content.push({
        type: 'text',
        text: `Your previous answer did not match the schema:\n${retryNote}\nAnswer again.`,
      });
    }
    const system = strict
      ? request.system
      : `${request.system}\n\nAnswer with JSON only, matching this JSON schema:\n${JSON.stringify(schema)}`;
    let response: Response;
    try {
      response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content },
          ],
          response_format: strict
            ? { type: 'json_schema', json_schema: { name: 'answer', schema, strict: false } }
            : { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(5 * 60 * 1000),
      });
    } catch {
      throw new AiError('ai_unavailable', 'The provider could not be reached');
    }
    if (response.status === 401 || response.status === 403) {
      throw new AiError('ai_key', `Provider answered ${response.status}`);
    }
    if (response.status === 429 || response.status === 503 || response.status === 529) {
      throw new AiError('ai_busy', `Provider answered ${response.status}`);
    }
    if (!response.ok) throw new AiError('ai_failed', `Provider answered ${response.status}`);
    const body = (await response.json().catch(() => null)) as {
      choices?: { message?: { content?: string; refusal?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
    } | null;
    const message = body?.choices?.[0]?.message;
    const { prompt_tokens: inputTokens, completion_tokens: outputTokens } = body?.usage ?? {};
    request.onUse?.(
      typeof inputTokens === 'number' && typeof outputTokens === 'number'
        ? { model, inputTokens, outputTokens, isEstimate: false }
        : {
            model,
            inputTokens: content.reduce(
              (tokens, part) => tokens + (part.text ? guessTokens(part.text) : IMAGE_TOKENS),
              guessTokens(system),
            ),
            outputTokens: guessTokens(message?.content ?? ''),
            isEstimate: true,
          },
    );
    if (message?.refusal) throw new AiError('ai_refused', 'The model declined the request');
    return { value: parseJson(message?.content ?? ''), model };
  }
}
