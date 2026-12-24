'use client';

import type { ApiResponse } from '@farmora/types';
import { useAdminAuthStore } from '@/store/useAdminAuthStore';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const { refreshToken, setTokens, clearSession } = useAdminAuthStore.getState();
  if (!refreshToken) {
    clearSession();
    return null;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        clearSession();
        return null;
      }
      const json = (await response.json()) as ApiResponse<{
        accessToken: string;
        refreshToken: string;
        expiresIn?: number;
      }>;
      if (!json.data?.accessToken || !json.data?.refreshToken) {
        clearSession();
        return null;
      }
      setTokens(
        json.data.accessToken,
        json.data.refreshToken,
        json.data.expiresIn,
      );
      return json.data.accessToken;
    } catch {
      clearSession();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;

  const execute = async (token: string | null) => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let token = auth ? useAdminAuthStore.getState().accessToken : null;
  let response = await execute(token);

  if (response.status === 401 && auth) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      token = refreshedToken;
      response = await execute(token);
    }
  }

  let payload: ApiResponse<T> & { message?: string | string[]; error?: string };
  try {
    payload = (await response.json()) as ApiResponse<T> & {
      message?: string | string[];
      error?: string;
    };
  } catch {
    throw new ApiClientError(
      response.status,
      `Unexpected server response (${response.status})`,
    );
  }

  if (!response.ok) {
    const msg = Array.isArray(payload.message)
      ? payload.message.join(', ')
      : payload.message ?? payload.error ?? `Request failed (${response.status})`;
    if (response.status === 401 && auth) {
      useAdminAuthStore.getState().clearSession();
    }
    throw new ApiClientError(response.status, msg);
  }

  return payload.data;
}
