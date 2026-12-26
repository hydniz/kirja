import {
  api,
  CLIENT_HEADER,
  PDF_PATH,
  type Endpoint,
  type ErrorCode,
  type ImportResult,
  type MediaVariant,
  type PdfPages,
  type Tokens,
  type UploadResponse,
} from '@kirja/contracts';
import type { z } from 'zod';

/** `offline` covers everything without a usable answer: no network, timeout, broken proxy. */
export type FailureCode = ErrorCode | 'offline';

export class RequestError extends Error {
  constructor(
    readonly code: FailureCode,
    readonly details?: unknown,
  ) {
    super(code);
  }
}

export interface TokenStore {
  load(): Promise<StoredTokens | null>;
  save(tokens: StoredTokens | null): Promise<void>;
}
export type StoredTokens = Pick<Tokens, 'accessToken' | 'refreshToken'>;

type Input<E extends Endpoint> = (E['body'] extends z.ZodType
  ? { body: z.input<E['body']> }
  : { body?: undefined }) & {
  params?: Record<string, string>;
  query?: Record<string, string | number>;
  timeoutMs?: number;
  signal?: AbortSignal;
};
type Args<E extends Endpoint> = E['body'] extends z.ZodType ? [Input<E>] : [Input<E>?];

export interface ApiClientOptions {
  /** Empty in browsers, where app and server share one address. */
  baseUrl?: string;
  /** Null in browsers, they keep the session in cookies the app cannot read. */
  tokens: TokenStore | null;
  fetch?: typeof fetch;
}

const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 180_000;
const IMPORT_TIMEOUT_MS = 60 * 60_000;
export const EXPORT_PATH = '/api/export';
export const importPath = (householdId: string) =>
  `/api/import?household=${encodeURIComponent(householdId)}`;
const sessionErrors: readonly string[] = ['unauthorized', 'session_expired'];

export class ApiClient {
  private current: StoredTokens | null = null;
  private loading: Promise<void> | null = null;
  private refreshing: Promise<void> | null = null;

  /** Changes when a person connects the app to another server. */
  baseUrl: string;

  constructor(private readonly options: ApiClientOptions) {
    this.baseUrl = options.baseUrl ?? '';
  }

  async call<E extends Endpoint>(
    endpoint: E,
    ...[input]: Args<E>
  ): Promise<z.output<E['response']>> {
    const { body, params = {}, query = {}, timeoutMs, signal } = (input ?? {}) as Input<Endpoint>;
    let path = endpoint.path;
    for (const [name, value] of Object.entries(params)) {
      path = path.replace(`:${name}`, encodeURIComponent(value));
    }
    const search = new URLSearchParams(
      Object.entries(query).map(([name, value]) => [name, String(value)]),
    ).toString();
    const request = () =>
      this.send(search ? `${path}?${search}` : path, {
        method: endpoint.method,
        timeoutMs,
        signal,
        ...(body === undefined
          ? {}
          : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
      });
    const result = endpoint.access === 'public' ? request() : this.withSession(request);
    return (await result) as z.output<E['response']>;
  }

  async upload(form: FormData): Promise<UploadResponse> {
    const request = () =>
      this.send('/api/media', { method: 'POST', body: form, timeoutMs: UPLOAD_TIMEOUT_MS });
    return (await this.withSession(request)) as UploadResponse;
  }

  /** The pages of a PDF as pictures. */
  async readPdf(file: Blob): Promise<PdfPages> {
    const request = () =>
      this.send(PDF_PATH, {
        method: 'POST',
        body: file,
        headers: { 'Content-Type': 'application/pdf' },
        timeoutMs: UPLOAD_TIMEOUT_MS,
      });
    return (await this.withSession(request)) as PdfPages;
  }

  /** Adds what an export holds. Large files take their time, so this waits up to an hour. */
  async importFile(file: Blob, householdId: string): Promise<ImportResult> {
    const request = () =>
      this.send(importPath(householdId), {
        method: 'POST',
        body: file,
        headers: { 'Content-Type': 'application/zip' },
        timeoutMs: IMPORT_TIMEOUT_MS,
      });
    return (await this.withSession(request)) as ImportResult;
  }

  /** Address and headers for a large file that the system sends or loads by itself. */
  async transferSource(path: string): Promise<{ url: string; headers: Record<string, string> }> {
    // Such a request cannot renew the session half way, so it starts with a fresh one.
    await this.withSession(() => this.send(api.sessions.path, { method: api.sessions.method }));
    return {
      url: this.baseUrl + path,
      headers: {
        [CLIENT_HEADER]: this.options.tokens ? 'native' : 'web',
        ...(this.current ? { Authorization: `Bearer ${this.current.accessToken}` } : {}),
      },
    };
  }

  /** Where a photo can be loaded from. Browsers send their cookies along, apps need a header. */
  async photoSource(mediaId: string, variant: MediaVariant) {
    await this.loadTokens();
    const uri = `${this.baseUrl}/api/media/${mediaId}/${variant}`;
    if (!this.current) return { uri };
    return {
      uri,
      headers: { Authorization: `Bearer ${this.current.accessToken}` },
      cacheKey: `${mediaId}-${variant}`,
    };
  }

  /** For requests this client does not make itself, after they were refused. */
  renewSession(): Promise<void> {
    return this.refresh();
  }

  async setTokens(tokens: StoredTokens | null): Promise<void> {
    this.current = tokens;
    this.loading = Promise.resolve();
    await this.options.tokens?.save(tokens);
  }

  /** Runs a request and once more after renewing an expired access token. */
  private async withSession<T>(request: () => Promise<T>): Promise<T> {
    await this.loadTokens();
    const usedToken = this.current?.accessToken;
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof RequestError) || !sessionErrors.includes(error.code)) throw error;
      // Someone else may have renewed it while this request was on its way.
      if (!this.options.tokens || this.current?.accessToken === usedToken) await this.refresh();
      return request();
    }
  }

  private refresh(): Promise<void> {
    this.refreshing ??= (async () => {
      const { refreshToken } = this.current ?? {};
      const { tokens } = await this.call(api.refresh, {
        body: refreshToken ? { refreshToken } : {},
      });
      if (tokens) await this.setTokens(tokens);
    })().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private loadTokens(): Promise<void> {
    this.loading ??= (async () => {
      this.current = (await this.options.tokens?.load()) ?? null;
    })();
    return this.loading;
  }

  private async send(
    path: string,
    {
      timeoutMs = TIMEOUT_MS,
      signal,
      headers,
      ...init
    }: RequestInit & { timeoutMs?: number; signal?: AbortSignal },
  ): Promise<unknown> {
    const { tokens, fetch: run = fetch } = this.options;
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    signal?.addEventListener('abort', abort);
    try {
      const response = await run(this.baseUrl + path, {
        ...init,
        signal: controller.signal,
        credentials: tokens ? 'omit' : 'same-origin',
        headers: {
          ...(headers as Record<string, string> | undefined),
          [CLIENT_HEADER]: tokens ? 'native' : 'web',
          ...(this.current ? { Authorization: `Bearer ${this.current.accessToken}` } : {}),
        },
      });
      const body = (await response.json()) as { code?: ErrorCode; details?: unknown };
      if (response.ok) return body;
      throw new RequestError(body.code ?? 'offline', body.details);
    } catch (error) {
      if (error instanceof RequestError) throw error;
      // Not JSON means that something between us and the server answered, such as a proxy.
      throw new RequestError('offline');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
}
