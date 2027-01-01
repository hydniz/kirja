import { errorResponseSchema } from '@kirja/contracts';
import {
  guideIntro,
  jsonSchema,
  publicApi,
  type PublicEndpoint,
} from '@kirja/contracts/public-api';
import type { z } from 'zod';

/** The schemas carry German texts for the documentation, tools only know the English ones. */
function withoutGerman(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutGerman);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, part]) => key !== 'de' || typeof part !== 'string')
      .map(([key, part]) => [key, withoutGerman(part)]),
  );
}
const schemaOf = (schema: z.ZodType, io: 'input' | 'output') =>
  withoutGerman(jsonSchema(schema, io)) as {
    properties?: Record<string, { description?: string }>;
  };

const parameters = (schema: z.ZodType | undefined, place: 'path' | 'query') =>
  Object.entries(schema ? (schemaOf(schema, 'input').properties ?? {}) : {}).map(
    ([name, { description, ...rest }]) => ({
      name,
      in: place,
      required: place === 'path',
      description,
      schema: rest,
    }),
  );

const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});
const picture = { schema: { type: 'string', format: 'binary' } };

function operation(name: string, endpoint: PublicEndpoint) {
  const { section, title, text, permission, params, query, response, example } = endpoint;
  return {
    operationId: name,
    tags: [section],
    summary: title.en,
    description: permission ? `${text.en}\n\nNeeds the permission \`${permission}\`.` : text.en,
    parameters: [...parameters(params, 'path'), ...parameters(query, 'query')],
    responses: {
      200: {
        description: 'Success',
        content: response
          ? { 'application/json': { schema: schemaOf(response, 'output'), example } }
          : { 'image/jpeg': picture, 'image/webp': picture },
      },
      401: error('The key is missing, wrong, paused or has ended'),
      403: error('The key lacks the permission'),
      ...(params || query ? { 404: error('It does not exist or the key may not see it') } : {}),
      ...(params || query ? { 422: error('A parameter is unknown or wrong') } : {}),
      429: error('Too many requests, see the Retry-After header'),
    },
  };
}

/** A description of the public API that other tools understand. */
export function publicOpenApi(version: string, address: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Kirja API',
      version,
      description: guideIntro.en,
      license: { name: 'AGPL-3.0-only', identifier: 'AGPL-3.0-only' },
    },
    servers: [{ url: address }],
    security: [{ key: [] }],
    paths: Object.fromEntries(
      Object.entries(publicApi).map(([name, endpoint]) => [
        endpoint.path.replace(/:(\w+)/g, '{$1}'),
        { get: operation(name, endpoint) },
      ]),
    ),
    components: {
      schemas: { Error: schemaOf(errorResponseSchema, 'output') },
      securitySchemes: {
        key: { type: 'http', scheme: 'bearer', description: 'An API key from the settings' },
      },
    },
  };
}
