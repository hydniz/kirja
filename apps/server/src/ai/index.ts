import type { Config } from '../config';
import { AnthropicProvider } from './anthropic';
import { OpenAiProvider } from './openai';
import type { AiProvider } from './provider';

/** The provider chosen in the configuration, null with AI_PROVIDER=none. */
export function createProvider(config: Config): AiProvider | null {
  const settings = {
    apiKey: config.AI_API_KEY ?? '',
    model: config.AI_MODEL,
    fastModel: config.AI_MODEL_FAST,
  };
  switch (config.AI_PROVIDER) {
    case 'anthropic':
      return new AnthropicProvider({ ...settings, baseUrl: config.AI_BASE_URL });
    case 'openai':
      return new OpenAiProvider({
        ...settings,
        baseUrl: config.AI_BASE_URL ?? 'https://api.openai.com/v1',
        strict: true,
      });
    case 'openai-compatible':
      return new OpenAiProvider({ ...settings, baseUrl: config.AI_BASE_URL ?? '', strict: false });
    case 'none':
      return null;
  }
}
