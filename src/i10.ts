import { version } from './version';
import { ApiKeys } from './api-keys/api-keys';
import { Automations } from './automations/automations';
import { Batch } from './batch/batch';
import { Broadcasts } from './broadcasts/broadcasts';
import type {
  DeleteOptions,
  GetOptions,
  PostOptions,
  PutOptions,
} from './common/interfaces';
import type { IdempotentRequest } from './common/interfaces/idempotent-request.interface';
import type { PatchOptions } from './common/interfaces/patch-option.interface';
import { hasDotSegment } from './common/utils/has-dot-segment';
import { ContactProperties } from './contact-properties/contact-properties';
import { Contacts } from './contacts/contacts';
import { Domains } from './domains/domains';
import { Emails } from './emails/emails';
import { Events } from './events/events';
import { Inboxes } from './inboxes/inboxes';
import type { ErrorResponse, Response } from './interfaces';
import { Logs } from './logs/logs';
import { OAuthGrants } from './oauth-grants/oauth-grants';
import { SecurityChecks } from './security-checks/security-checks';
import { Segments } from './segments/segments';
import { Suppressions } from './suppressions/suppressions';
import { Templates } from './templates/templates';
import { Topics } from './topics/topics';
import { Usage } from './usage/usage';
import { Webhooks } from './webhooks/webhooks';

const defaultBaseUrl = 'https://api.i10.tech';
const defaultUserAgent = `i10-node:${version}`;

function getDefaultBaseUrl(): string {
  return typeof process !== 'undefined' && process.env
    ? process.env.I10_BASE_URL || defaultBaseUrl
    : defaultBaseUrl;
}

function getDefaultUserAgent(): string {
  return typeof process !== 'undefined' && process.env
    ? process.env.I10_USER_AGENT || defaultUserAgent
    : defaultUserAgent;
}

function isDebugEnabled(): boolean {
  return typeof process !== 'undefined' && process.env
    ? process.env.I10_DEBUG === 'true'
    : false;
}

export interface I10Options {
  baseUrl?: string;
  userAgent?: string;
}

type I10ApiKeyFunction = () => string | Promise<string>;

export type I10ApiKey = string | I10ApiKeyFunction;

type HeadersResult =
  | { headers: Headers; error: null }
  | { headers: null; error: ErrorResponse };

export class I10 {
  readonly key?: string;
  readonly baseUrl: string;
  readonly userAgent: string;
  private readonly keyFunction?: I10ApiKeyFunction;
  private readonly debug: boolean;
  private readonly headers: Headers;

  readonly segments = new Segments(this);
  readonly apiKeys = new ApiKeys(this);
  /**
   * @deprecated Use segments instead
   */
  readonly audiences = this.segments;
  readonly automations = new Automations(this);
  readonly batch = new Batch(this);
  readonly broadcasts = new Broadcasts(this);
  readonly contactProperties = new ContactProperties(this);
  readonly contacts = new Contacts(this);
  readonly domains = new Domains(this);
  readonly emails = new Emails(this);
  readonly events = new Events(this);
  readonly inboxes = new Inboxes(this);
  readonly logs = new Logs(this);
  readonly oauthGrants = new OAuthGrants(this);
  readonly securityChecks = new SecurityChecks(this);
  readonly suppressions = new Suppressions(this);
  readonly templates = new Templates(this);
  readonly topics = new Topics(this);
  readonly usage = new Usage(this);
  readonly webhooks = new Webhooks(this);

  constructor(key?: I10ApiKey, options?: I10Options) {
    if (typeof key === 'function') {
      this.keyFunction = key;
    } else {
      this.key = key;

      if (!this.key) {
        if (typeof process !== 'undefined' && process.env) {
          this.key = process.env.I10_API_KEY;
        }

        if (!this.key) {
          throw new Error(
            'Missing API key. Pass it to the constructor `new I10("i10_live_123")` or set `I10_API_KEY`.',
          );
        }
      }
    }

    this.baseUrl = options?.baseUrl ?? getDefaultBaseUrl();
    this.userAgent = options?.userAgent ?? getDefaultUserAgent();
    this.debug = isDebugEnabled();

    this.headers = new Headers({
      'User-Agent': this.userAgent,
      'Content-Type': 'application/json',
    });

    if (this.key) {
      this.headers.set('Authorization', `Bearer ${this.key}`);
    }
  }

  private keyError(
    name: 'application_error' | 'missing_api_key' | 'invalid_api_key',
    message: string,
    path: string,
    cause?: unknown,
  ): HeadersResult {
    const error: ErrorResponse = { name, statusCode: null, message };
    this.logError(error, path, undefined, cause);
    return { headers: null, error };
  }

  private async getHeaders(path: string): Promise<HeadersResult> {
    const headers = new Headers(this.headers);
    const keyFunction = this.keyFunction;

    if (!keyFunction || hasDotSegment(path)) {
      return { headers, error: null };
    }

    let key: unknown;
    try {
      key = await keyFunction();
    } catch (err) {
      const thrown = err instanceof Error ? err.message : err;
      const detail = typeof thrown === 'string' && thrown ? `: ${thrown}` : '.';
      return this.keyError(
        'application_error',
        `Unable to get the API key from the API key function${detail}`,
        path,
        err,
      );
    }

    const trimmedKey = typeof key === 'string' ? key.trim() : '';
    if (!trimmedKey) {
      return this.keyError(
        'missing_api_key',
        'The API key function must return a non-empty string. No request was sent.',
        path,
      );
    }

    try {
      headers.set('Authorization', `Bearer ${trimmedKey}`);
    } catch {
      return this.keyError(
        'invalid_api_key',
        'The API key function returned a key that is not a valid header value. No request was sent.',
        path,
      );
    }

    return { headers, error: null };
  }

  private logError(
    error: ErrorResponse,
    path: string,
    status?: number,
    cause?: unknown,
  ): void {
    if (!this.debug) {
      return;
    }

    console.error('[i10 API Error]:', {
      ...(status !== undefined && { status }),
      error,
      path,
      ...(cause !== undefined && { cause }),
    });
  }

  async fetchRequest<T>(path: string, options = {}): Promise<Response<T>> {
    if (hasDotSegment(path)) {
      return {
        data: null,
        error: {
          message: 'Path parameters cannot be `.` or `..`.',
          statusCode: null,
          name: 'invalid_parameter',
        },
        headers: null,
      };
    }

    const { signal } = options as RequestInit;

    try {
      const response = await fetch(`${this.baseUrl}${path}`, options);

      if (!response.ok) {
        try {
          const rawError = await response.text();
          const parsedError = JSON.parse(rawError);

          this.logError(parsedError, path, response.status);

          return {
            data: null,
            error: parsedError,
            headers: Object.fromEntries(response.headers.entries()),
          };
        } catch (err) {
          if (signal?.aborted && err === signal.reason) {
            throw err;
          }

          if (err instanceof SyntaxError) {
            const error: ErrorResponse = {
              name: 'application_error',
              statusCode: response.status,
              message:
                'Internal server error. We are unable to process your request right now, please try again later.',
            };

            this.logError(error, path, response.status);

            return {
              data: null,
              error,
              headers: Object.fromEntries(response.headers.entries()),
            };
          }

          const error: ErrorResponse = {
            message: response.statusText,
            statusCode: response.status,
            name: 'application_error',
          };

          if (err instanceof Error) {
            const errorWithMessage = { ...error, message: err.message };

            this.logError(errorWithMessage, path, response.status);

            return {
              data: null,
              error: errorWithMessage,
              headers: Object.fromEntries(response.headers.entries()),
            };
          }

          this.logError(error, path, response.status);

          return {
            data: null,
            error,
            headers: Object.fromEntries(response.headers.entries()),
          };
        }
      }

      const data = await response.json();
      return {
        data,
        error: null,
        headers: Object.fromEntries(response.headers.entries()),
      };
    } catch {
      const error: ErrorResponse = {
        name: 'application_error',
        statusCode: null,
        message: 'Unable to fetch data. The request could not be resolved.',
      };

      this.logError(error, path);

      return {
        data: null,
        error,
        headers: null,
      };
    }
  }

  async post<T>(
    path: string,
    entity?: unknown,
    options: PostOptions & IdempotentRequest = {},
  ): Promise<Response<T>> {
    const headersResult = await this.getHeaders(path);
    if (headersResult.error) {
      return { data: null, error: headersResult.error, headers: null };
    }
    const { headers } = headersResult;
    const isFormData =
      typeof FormData !== 'undefined' && entity instanceof FormData;

    if (isFormData) {
      headers.delete('Content-Type');
    }

    if (options.headers) {
      for (const [key, value] of new Headers(options.headers).entries()) {
        headers.set(key, value);
      }
    }
    if (options.idempotencyKey) {
      headers.set('Idempotency-Key', options.idempotencyKey);
    }
    const requestOptions = {
      method: 'POST',
      body: isFormData ? entity : JSON.stringify(entity),
      ...options,
      headers,
    };

    return this.fetchRequest<T>(path, requestOptions);
  }

  async get<T>(path: string, options: GetOptions = {}): Promise<Response<T>> {
    const headersResult = await this.getHeaders(path);
    if (headersResult.error) {
      return { data: null, error: headersResult.error, headers: null };
    }
    const { headers } = headersResult;
    if (options.headers) {
      for (const [key, value] of new Headers(options.headers).entries()) {
        headers.set(key, value);
      }
    }
    const requestOptions = {
      method: 'GET',
      ...options,
      headers,
    };

    return this.fetchRequest<T>(path, requestOptions);
  }

  async put<T>(
    path: string,
    entity: unknown,
    options: PutOptions = {},
  ): Promise<Response<T>> {
    const headersResult = await this.getHeaders(path);
    if (headersResult.error) {
      return { data: null, error: headersResult.error, headers: null };
    }
    const { headers } = headersResult;
    if (options.headers) {
      for (const [key, value] of new Headers(options.headers).entries()) {
        headers.set(key, value);
      }
    }
    const requestOptions = {
      method: 'PUT',
      body: JSON.stringify(entity),
      ...options,
      headers,
    };

    return this.fetchRequest<T>(path, requestOptions);
  }

  async patch<T>(
    path: string,
    entity: unknown,
    options: PatchOptions = {},
  ): Promise<Response<T>> {
    const headersResult = await this.getHeaders(path);
    if (headersResult.error) {
      return { data: null, error: headersResult.error, headers: null };
    }
    const { headers } = headersResult;
    if (options.headers) {
      for (const [key, value] of new Headers(options.headers).entries()) {
        headers.set(key, value);
      }
    }
    const requestOptions = {
      method: 'PATCH',
      body: JSON.stringify(entity),
      ...options,
      headers,
    };

    return this.fetchRequest<T>(path, requestOptions);
  }

  async delete<T>(
    path: string,
    query?: unknown,
    options: DeleteOptions = {},
  ): Promise<Response<T>> {
    const headersResult = await this.getHeaders(path);
    if (headersResult.error) {
      return { data: null, error: headersResult.error, headers: null };
    }
    const { headers } = headersResult;
    if (options.headers) {
      for (const [key, value] of new Headers(options.headers).entries()) {
        headers.set(key, value);
      }
    }
    const requestOptions = {
      method: 'DELETE',
      body: query === undefined ? undefined : JSON.stringify(query),
      ...options,
      headers,
    };

    return this.fetchRequest<T>(path, requestOptions);
  }
}
