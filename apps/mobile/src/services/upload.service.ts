import type { ApiEnvelope } from '@/types/marketplace';
import {
  API_BASE_URL,
  ApiError,
  performRefreshTokenRotation,
} from './api-client';
import { tokenStorage } from './token-storage';

async function uploadFormFile(
  endpoint: '/uploads/images' | '/uploads/documents',
  asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
  },
  retryOnUnauthorized = true,
) {
  const accessToken = await tokenStorage.getAccessToken();
  const formData = new FormData();
  const fallbackName = `farmora-${Date.now()}.jpg`;
  formData.append('file', {
    uri: asset.uri,
    name: asset.fileName ?? fallbackName,
    type: asset.mimeType ?? 'image/jpeg',
  } as unknown as Blob);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: formData,
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      0,
      isTimeout
        ? 'Upload timed out. Please check your connection and try again.'
        : 'Unable to reach upload server.',
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 401 && retryOnUnauthorized) {
    const nextAccess = await performRefreshTokenRotation();
    if (nextAccess) {
      return uploadFormFile(endpoint, asset, false);
    }
  }

  const rawText = await response.text();
  let json:
    | (ApiEnvelope<{
        assetId?: string;
        url: string;
        signedUrl?: string;
        path: string;
        filename: string;
      }> & { message?: string })
    | null = null;
  if (rawText.length > 0) {
    try {
      json = JSON.parse(rawText);
    } catch {
      json = null;
    }
  }

  if (!response.ok || !json?.data) {
    throw new ApiError(
      response.status,
      json?.message ?? 'File upload failed.',
      json,
    );
  }

  return json.data;
}

export async function uploadImageAsset(asset: {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}): Promise<{ url: string; path: string; filename: string; assetId?: string }> {
  return uploadFormFile('/uploads/images', asset);
}

export async function uploadPrivateDocument(asset: {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}): Promise<{
  assetId?: string;
  url: string;
  signedUrl?: string;
  path: string;
  filename: string;
}> {
  return uploadFormFile('/uploads/documents', asset);
}
