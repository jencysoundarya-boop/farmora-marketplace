import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { StoredAssetType, UserRole } from '../generated/prisma/enums.js';
import { UploadsService } from './uploads.service.js';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function resolveRequestBaseUrl(req: Request): string {
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : '';
}

function parseAssetType(raw?: string): StoredAssetType {
  if (
    raw === StoredAssetType.FARM_GALLERY ||
    raw === StoredAssetType.PROFILE_PHOTO ||
    raw === StoredAssetType.VERIFICATION_DOCUMENT
  ) {
    return raw;
  }
  return StoredAssetType.PRODUCT;
}

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Roles(UserRole.FARMER, UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Post('images')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  async uploadImage(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
    @Query('visibility') visibility?: string,
    @Query('assetType') assetType?: string,
  ) {
    if (!file) {
      throw new BadRequestException('Image file is required.');
    }

    const result = await this.uploadsService.storeUploadedFile({
      ownerUserId: user.userId,
      file,
      visibility:
        visibility?.toUpperCase() === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
      assetType: parseAssetType(assetType),
      requestBaseUrl: resolveRequestBaseUrl(req),
    });

    return wrapResponse(result, 'Image uploaded successfully.');
  }

  @Roles(UserRole.FARMER, UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Post('documents')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  async uploadPrivateDocument(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    if (!file) {
      throw new BadRequestException('Verification document file is required.');
    }

    const result = await this.uploadsService.storeUploadedFile({
      ownerUserId: user.userId,
      file,
      visibility: 'PRIVATE',
      assetType: StoredAssetType.VERIFICATION_DOCUMENT,
      requestBaseUrl: resolveRequestBaseUrl(req),
    });

    return wrapResponse(result, 'Private verification document uploaded.');
  }

  @Roles(
    UserRole.CUSTOMER,
    UserRole.FARMER,
    UserRole.DELIVERY_PARTNER,
    UserRole.ADMIN,
  )
  @Get('assets/:id/signed-url')
  async getSignedAssetUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const signed = await this.uploadsService.getSignedUrlForAsset(
      id,
      user,
      resolveRequestBaseUrl(req),
    );
    return wrapResponse(signed);
  }

  @Public()
  @Get('private/:id')
  async servePrivateDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expires') expires: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res() res: Response,
  ) {
    const doc = await this.uploadsService.readPrivateAssetWithSignature(
      id,
      expires,
      sig,
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const safeFilename = doc.filename
      .replace(/[\r\n";\\]/g, '_')
      .replace(/[^\x20-\x7E]/g, '_')
      .slice(0, 120);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFilename || 'document'}"`,
    );
    res.send(doc.buffer);
  }
}
