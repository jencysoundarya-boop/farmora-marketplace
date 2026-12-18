import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import {
  StorageVisibility,
  StoredAssetType,
  UserRole,
} from '../generated/prisma/enums.js';
import {
  StorageProvider,
  type AssetVisibility,
} from '../integrations/storage.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageProvider,
  ) {}

  async storeUploadedFile(params: {
    ownerUserId: string;
    file: Express.Multer.File;
    visibility: AssetVisibility;
    assetType: StoredAssetType;
    requestBaseUrl: string;
  }) {
    const stored = await this.storage.putObject({
      buffer: params.file.buffer,
      mimeType: params.file.mimetype,
      originalName: params.file.originalname,
      visibility: params.visibility,
      prefix: params.assetType.toLowerCase(),
    });

    const asset = await this.prisma.storedAsset.create({
      data: {
        ownerUserId: params.ownerUserId,
        storageKey: stored.storageKey,
        provider: stored.provider,
        visibility:
          params.visibility === 'PRIVATE'
            ? StorageVisibility.PRIVATE
            : StorageVisibility.PUBLIC,
        assetType: params.assetType,
        mimeType: params.file.mimetype,
        sizeBytes: params.file.size,
        originalName: params.file.originalname,
        publicUrl: stored.publicUrl,
      },
    });

    if (params.visibility === 'PRIVATE') {
      const signedUrl = await this.buildSignedAccessUrl(
        asset.id,
        stored.provider,
        stored.storageKey,
        params.requestBaseUrl,
      );
      return {
        assetId: asset.id,
        filename: stored.filename,
        mimeType: params.file.mimetype,
        size: params.file.size,
        visibility: 'PRIVATE',
        provider: stored.provider,
        path: `/api/v1/uploads/private/${asset.id}`,
        url: signedUrl,
        signedUrl,
      };
    }

    const publicUrl =
      stored.publicUrl?.startsWith('http://') ||
      stored.publicUrl?.startsWith('https://')
        ? stored.publicUrl
        : `${params.requestBaseUrl}${stored.publicUrl ?? `/uploads/${stored.filename}`}`;

    return {
      assetId: asset.id,
      filename: stored.filename,
      mimeType: params.file.mimetype,
      size: params.file.size,
      visibility: 'PUBLIC',
      provider: stored.provider,
      path: stored.publicUrl ?? `/uploads/${stored.filename}`,
      url: publicUrl,
    };
  }

  async getSignedUrlForAsset(
    assetId: string,
    actor: AuthenticatedUser,
    requestBaseUrl: string,
  ) {
    const asset = await this.prisma.storedAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset) {
      throw new NotFoundException(`Asset ${assetId} not found.`);
    }

    if (
      asset.visibility === StorageVisibility.PRIVATE &&
      actor.role !== UserRole.ADMIN &&
      asset.ownerUserId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Access denied to this private verification document.',
      );
    }

    if (asset.visibility === StorageVisibility.PUBLIC && asset.publicUrl) {
      const url =
        asset.publicUrl.startsWith('http://') ||
        asset.publicUrl.startsWith('https://')
          ? asset.publicUrl
          : `${requestBaseUrl}${asset.publicUrl}`;
      return {
        assetId: asset.id,
        visibility: asset.visibility,
        url,
        expiresInSeconds: null,
      };
    }

    const signedUrl = await this.buildSignedAccessUrl(
      asset.id,
      asset.provider,
      asset.storageKey,
      requestBaseUrl,
      300,
    );
    return {
      assetId: asset.id,
      visibility: asset.visibility,
      url: signedUrl,
      expiresInSeconds: 300,
    };
  }

  async readPrivateAssetWithSignature(
    assetId: string,
    expires: string | undefined,
    sig: string | undefined,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    if (!expires || !sig) {
      throw new ForbiddenException('Signed URL parameters are required.');
    }
    const valid = this.storage.verifySignedPrivateAccess(assetId, expires, sig);
    if (!valid) {
      throw new ForbiddenException('Signed document link is invalid or expired.');
    }

    const asset = await this.prisma.storedAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset) {
      throw new NotFoundException(`Asset ${assetId} not found.`);
    }

    const buffer = await this.storage.readLocalObject(
      asset.storageKey,
      'PRIVATE',
    );
    if (!buffer) {
      throw new NotFoundException(`Document content not found for ${assetId}.`);
    }

    return {
      buffer,
      mimeType: asset.mimeType,
      filename: asset.originalName,
    };
  }

  private async buildSignedAccessUrl(
    assetId: string,
    provider: string,
    storageKey: string,
    requestBaseUrl: string,
    ttlSeconds = 300,
  ): Promise<string> {
    if (provider === 's3') {
      return this.storage.createS3PresignedGetUrl(storageKey, ttlSeconds);
    }
    const { expires, sig } = this.storage.createSignedPrivateAccessParams(
      assetId,
      ttlSeconds,
    );
    return `${requestBaseUrl}/api/v1/uploads/private/${assetId}?expires=${expires}&sig=${sig}`;
  }
}
