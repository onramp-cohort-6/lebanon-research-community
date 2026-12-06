import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { User } from '@repo/db';
import {
  uploadCreateRequestSchema,
  type FileResponse,
  type UploadCreateRequest,
  type UploadCreateResponse,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { FilesService } from './files.service';
import { DOWNLOAD_URL_TTL_SECONDS } from './files.constants';

@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('uploads')
  createUpload(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(uploadCreateRequestSchema))
    body: UploadCreateRequest,
  ): Promise<UploadCreateResponse> {
    return this.filesService.createUpload(user.id, body);
  }

  @Post(':id/complete')
  complete(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FileResponse> {
    return this.filesService.complete(user.id, id);
  }

  /** Redirects to a short-lived signed link; usable directly as an <img src>. */
  @Get(':id/content')
  async content(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const url = await this.filesService.downloadUrl(user.id, id);
    // The browser may reuse the redirect while the signed link is still valid
    res.set(
      'Cache-Control',
      `private, max-age=${DOWNLOAD_URL_TTL_SECONDS - 60}`,
    );
    res.redirect(302, url);
  }
}
