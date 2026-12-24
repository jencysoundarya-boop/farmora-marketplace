import { Platform } from 'react-native';
import type { ApiEnvelope, AuthSessionPayload } from '@/types/marketplace';
import { tokenStorage } from './token-storage';

const DEFAULT_API_URL =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:4000/api/v1'
    : 'http://localhost:4000/api/v1';

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  const isDevRuntime = typeof __DEV__ !== 'undefined' ? __DEV__ : true;

  if (!isDevRuntime) {
    if (
      !configured ||
      !configured.startsWith('https://') ||
      /(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.)/i.test(configured)
    ) {
      throw new Error(
        'Production FARMORA mobile builds require an HTTPS EXPO_PUBLIC_API_URL.',
      );
    }
  }

  return configured || DEFAULT_API_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerSessionExpiredListener(
  listener: SessionExpiredListener,
): void {
  sessionExpiredListener = listener;
}

function extractErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (Array.isArray(record.message)) {
      return record.message.map(String).join('\n');
    }
    if (typeof record.message === 'string' && record.message.length > 0) {
      return record.message;
    }
  }
  return `Request failed (${status})`;
}

export async function performRefreshTokenRotation(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const currentRefresh = await tokenStorage.getRefreshToken();
      if (!currentRefresh) {
        return null;
      }

      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: currentRefresh }),
      });

      if (!response.ok) {
        await tokenStorage.clearTokens();
        sessionExpiredListener?.();
        return null;
      }

      const json = (await response.json()) as ApiEnvelope<AuthSessionPayload>;
      await tokenStorage.saveTokens(
        json.data.accessToken,
        json.data.refreshToken,
      );
      return json.data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  authenticated?: boolean;
  retryOnUnauthorized?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    authenticated = true,
    retryOnUnauthorized = true,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (authenticated) {
    const accessToken = await tokenStorage.getAccessToken();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
  }

  let response: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      0,
      isTimeout
        ? 'Request timed out. Please check your internet connection and try again.'
        : `Cannot reach FARMORA API at ${API_BASE_URL}. Ensure the API is running and your phone is on the same Wi-Fi.`,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (
    response.status === 401 &&
    authenticated &&
    retryOnUnauthorized
  ) {
    const nextAccess = await performRefreshTokenRotation();
    if (nextAccess) {
      return apiRequest<T>(path, {
        method,
        body,
        authenticated,
        retryOnUnauthorized: false,
      });
    }
  }

  const rawText = await response.text();
  let parsed: unknown = null;
  if (rawText.length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { message: rawText };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractErrorMessage(parsed, response.status),
      parsed,
    );
  }

  const envelope = parsed as ApiEnvelope<T>;
  return envelope.data;
}
