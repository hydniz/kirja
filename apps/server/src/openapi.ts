import { api, API_VERSION, errorResponseSchema, type Endpoint } from '@kirja/contracts';
import { z } from 'zod';

const toSchema = (schema: z.ZodType, io: 'input' | 'output') => {
  const { $schema: _dialect, ...json } = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  return json;
};
const json = (schema: unknown) => ({ 'application/json': { schema } });

function parameters(endpoint: Endpoint) {
  return (['params', 'query'] as const).flatMap((source) => {
    const schema = endpoint[source];
    if (!schema) return [];
    const { properties = {}, required = [] } = toSchema(schema, 'input');
    return Object.entries(properties).map(([name, property]) => ({
      name,
      in: source === 'params' ? 'path' : 'query',
      required: source === 'params' || required.includes(name),
      schema: property,
    }));
  });
}

export function openApiDocument(version: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [name, endpoint] of Object.entries(api) as [string, Endpoint][]) {
    const path = endpoint.path.replace(/:(\w+)/g, '{$1}');
    (paths[path] ??= {})[endpoint.method.toLowerCase()] = {
      operationId: name,
      summary: endpoint.summary,
      ...(endpoint.access === 'public' ? {} : { security: [{ bearer: [] }, { cookie: [] }] }),
      parameters: parameters(endpoint),
      ...(endpoint.body
        ? { requestBody: { required: true, content: json(toSchema(endpoint.body, 'input')) } }
        : {}),
      responses: {
        200: { description: 'Success', content: json(toSchema(endpoint.response, 'output')) },
        default: { description: 'Error', content: json({ $ref: '#/components/schemas/Error' }) },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Kirja API', version, 'x-api-version': API_VERSION },
    paths,
    components: {
      schemas: { Error: toSchema(errorResponseSchema, 'output') },
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer' },
        cookie: { type: 'apiKey', in: 'cookie', name: 'kirja_access' },
      },
    },
  };
}
