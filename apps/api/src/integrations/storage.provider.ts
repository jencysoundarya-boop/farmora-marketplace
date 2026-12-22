import { BadRequestException, Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type AssetVisibility = 'PUBLIC' | 'PRIVATE';

export interface StoreObjectInput {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
  visibility: AssetVisibility;
  prefix: string;
}

export interface StoredObjectResult {
  provider: 'local' | 's3';
  storageKey: string;
  publicUrl: string | null;
  filename: string;
}

const PUBLIC_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
const PRIVATE_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads-private');

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const ALLOWED_DOC_MIME: Record<string, string> = {
  ...ALLOWED_IMAGE_MIME,
  'application/pdf': '.pdf',
};

function hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

function hmacSha256(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeObjectKeyPath(storageKey: string): string {
  return storageKey
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
    .map(encodeRfc3986)
    .join('/');
}

export function buildS3ObjectUrl(params: {
  bucket: string;
  region?: string;
  endpoint?: string;
  storageKey: string;
}): URL {
  const bucket = params.bucket.trim();
  if (!bucket) {
    throw new BadRequestException(
      'S3_BUCKET must be configured when STORAGE_PROVIDER=s3.',
    );
  }
  const region = params.region?.trim() || 'ap-south-1';
  const encodedKey = encodeObjectKeyPath(params.storageKey);
  const endpointRaw = params.endpoint?.trim();

  if (!endpointRaw) {
    return new URL(
      `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`,
    );
  }

  const parsed = new URL(endpointRaw);
  const trimmedBasePath = parsed.pathname.replace(/\/+$/, '');
  const lowerHost = parsed.hostname.toLowerCase();
  const lowerBucket = bucket.toLowerCase();

  // Upgrade generic AWS regional endpoint (e.g. https://s3.ap-south-1.amazonaws.com)
  // to virtual-hosted-style so the bucket is never dropped from the URL.
  const isGenericAwsS3Host = /^s3([.-][a-z0-9-]+)?\.amazonaws\.com$/i.test(
    lowerHost,
  );
  if (isGenericAwsS3Host && trimmedBasePath === '') {
    return new URL(`https://${bucket}.${parsed.host}/${encodedKey}`);
  }

  // Already a virtual-hosted URL containing the bucket subdomain (e.g. <bucket>.s3... or <bucket>.r2...)
  if (lowerHost.startsWith(`${lowerBucket}.`)) {
    return new URL(`${parsed.origin}${trimmedBasePath}/${encodedKey}`);
  }

  // Custom S3-compatible endpoint (e.g. Cloudflare R2, MinIO, Backblaze B2):
  // avoid duplicating bucket if the endpoint path already ends with /<bucket>.
  const encodedBucket = encodeRfc3986(bucket);
  const pathSegments = trimmedBasePath
    .split('/')
    .filter((s) => s.length > 0);
  const lastSegment = pathSegments[pathSegments.length - 1];
  const alreadyHasBucketPath =
    lastSegment !== undefined &&
    decodeURIComponent(lastSegment).toLowerCase() === lowerBucket;

  const finalPath = alreadyHasBucketPath
    ? `${trimmedBasePath}/${encodedKey}`
    : `${trimmedBasePath}/${encodedBucket}/${encodedKey}`;

  return new URL(`${parsed.origin}${finalPath}`);
}

@Injectable()
export class StorageProvider {
  get providerName(): 'local' | 's3' {
    const raw = (process.env.STORAGE_PROVIDER ?? 'local').trim().toLowerCase();
    return raw === 's3' ? 's3' : 'local';
  }

  private getSigningSecret(): string {
    const secret =
      process.env.STORAGE_SIGNING_SECRET?.trim() ||
      process.env.AUTH_TOKEN_PEPPER?.trim();
    if (secret && secret.length >= 16) {
      return secret;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('STORAGE_SIGNING_SECRET is required in production mode.');
    }
    return secret || 'farmora-dev-storage-signing-secret';
  }

  validateFile(
    buffer: Buffer,
    mimeType: string,
    allowDocuments: boolean,
  ): string {
    const normalized = mimeType.toLowerCase();
    const map = allowDocuments ? ALLOWED_DOC_MIME : ALLOWED_IMAGE_MIME;
    const ext = map[normalized];
    if (!ext) {
      throw new BadRequestException(
        allowDocuments
          ? 'Only JPEG, PNG, WEBP, and PDF files are permitted.'
          : 'Only JPEG, PNG, and WEBP image uploads are supported.',
      );
    }
    if (!hasValidMagicBytes(buffer, normalized)) {
      throw new BadRequestException(
        'Uploaded file content does not match its declared MIME type.',
      );
    }
    return ext;
  }

  async putObject(input: StoreObjectInput): Promise<StoredObjectResult> {
    const allowDocs = input.visibility === 'PRIVATE';
    const ext = this.validateFile(input.buffer, input.mimeType, allowDocs);
    const filename = `${crypto.randomUUID()}${ext}`;
    const storageKey =
      input.visibility === 'PRIVATE' ? `private/${filename}` : filename;

    if (this.providerName === 's3') {
      return this.putS3Object(storageKey, filename, input);
    }

    const targetDir =
      input.visibility === 'PRIVATE' ? PRIVATE_UPLOAD_DIR : PUBLIC_UPLOAD_DIR;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    await fs.promises.writeFile(path.join(targetDir, filename), input.buffer);

    return {
      provider: 'local',
      storageKey,
      filename,
      publicUrl: input.visibility === 'PUBLIC' ? `/uploads/${filename}` : null,
    };
  }

  async readLocalObject(
    storageKey: string,
    visibility: AssetVisibility,
  ): Promise<Buffer | null> {
    const baseDir =
      visibility === 'PRIVATE' ? PRIVATE_UPLOAD_DIR : PUBLIC_UPLOAD_DIR;
    const safeName = path.basename(storageKey);
    const fullPath = path.join(baseDir, safeName);
    if (!fs.existsSync(fullPath)) return null;
    return fs.promises.readFile(fullPath);
  }

  createSignedPrivateAccessParams(
    assetId: string,
    ttlSeconds = 300,
  ): { expires: number; sig: string } {
    const expires = Math.floor(Date.now() / 1000) + Math.max(30, ttlSeconds);
    const payload = `${assetId}:${expires}`;
    const sig = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(payload)
      .digest('hex');
    return { expires, sig };
  }

  verifySignedPrivateAccess(
    assetId: string,
    expiresRaw: string,
    sigRaw: string,
  ): boolean {
    const expires = Number(expiresRaw);
    if (!Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(`${assetId}:${expires}`)
      .digest('hex');
    const a = Buffer.from(sigRaw);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  createS3PresignedGetUrl(storageKey: string, ttlSeconds = 300): string {
    const bucket = process.env.S3_BUCKET?.trim() ?? '';
    const region = process.env.S3_REGION?.trim() || 'ap-south-1';
    const accessKey = process.env.S3_ACCESS_KEY_ID?.trim() ?? '';
    const secretKey = process.env.S3_SECRET_ACCESS_KEY?.trim() ?? '';

    const url = buildS3ObjectUrl({
      bucket,
      region,
      endpoint: process.env.S3_ENDPOINT,
      storageKey,
    });
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${region}/s3/aws4_request`;

    url.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
    url.searchParams.set('X-Amz-Credential', `${accessKey}/${scope}`);
    url.searchParams.set('X-Amz-Date', amzDate);
    url.searchParams.set('X-Amz-Expires', String(Math.max(30, ttlSeconds)));
    url.searchParams.set('X-Amz-SignedHeaders', 'host');

    const canonicalQuery = Array.from(url.searchParams.entries())
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalRequest = [
      'GET',
      url.pathname,
      canonicalQuery,
      `host:${url.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    url.searchParams.set('X-Amz-Signature', signature);
    return url.toString();
  }

  private async putS3Object(
    storageKey: string,
    filename: string,
    input: StoreObjectInput,
  ): Promise<StoredObjectResult> {
    const bucket = process.env.S3_BUCKET?.trim();
    const region = process.env.S3_REGION?.trim() || 'ap-south-1';
    const accessKey = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    if (!bucket || !accessKey || !secretKey) {
      throw new BadRequestException(
        'S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY must be configured when STORAGE_PROVIDER=s3.',
      );
    }

    const objectUrl = buildS3ObjectUrl({
      bucket,
      region,
      endpoint: process.env.S3_ENDPOINT,
      storageKey,
    });

    const payloadHash = sha256Hex(input.buffer);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${region}/s3/aws4_request`;

    const canonicalHeaders = `host:${objectUrl.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [
      'PUT',
      objectUrl.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const response = await fetch(objectUrl.toString(), {
      method: 'PUT',
      headers: {
        'Content-Type': input.mimeType,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authHeader,
      },
      body: new Uint8Array(input.buffer),
    });

    if (!response.ok) {
      throw new BadRequestException(
        `Cloud storage upload failed with HTTP ${response.status}.`,
      );
    }

    const publicBase = process.env.STORAGE_PUBLIC_BASE_URL?.trim();
    const encodedKey = encodeObjectKeyPath(storageKey);
    const publicUrl =
      input.visibility === 'PUBLIC'
        ? publicBase
          ? `${publicBase.replace(/\/$/, '')}/${encodedKey}`
          : objectUrl.toString()
        : null;

    return {
      provider: 's3',
      storageKey,
      filename,
      publicUrl,
    };
  }
}
