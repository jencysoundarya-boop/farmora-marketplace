import type { ApiEnvelope } from '@/types/marketplace';
import { API_BASE_URL, ApiError } from './api-client';
import { tokenStorage } from './token-storage';

async function uploadFormFile(
  endpoint: '/uploads/images' | '/uploads/documents',
  asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
  },
) {
  const accessToken = await tokenStorage.getAccessToken();
  const formData = new FormData();
  const fallbackName = `farmora-${Date.now()}.jpg`;
  formData.append('file', {
    uri: asset.uri,
    name: asset.fileName ?? fallbackName,
    type: asset.mimeType ?? 'image/jpeg',
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: formData,
  });

  const json = (await response.json()) as ApiEnvelope<{
    assetId?: string;
    url: string;
    signedUrl?: string;
    path: string;
    filename: string;
  }> & { message?: string };

  if (!response.ok) {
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
