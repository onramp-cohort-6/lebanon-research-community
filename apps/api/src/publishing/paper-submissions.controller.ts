import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  paperSubmissionCreateRequestSchema,
  researcherPaperListRequestSchema,
  type PaperSubmissionCreateRequest,
  type PaperSubmissionListResponse,
  type PaperSubmissionResponse,
  type ResearcherPaperListRequest,
  type ResearcherPaperListResponse,
} from '@repo/contracts';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { PaperSubmissionsService } from './paper-submissions.service';

// "This is my paper", and the papers on a profile (task-115)
@Controller()
export class PaperSubmissionsController {
  constructor(private readonly submissions: PaperSubmissionsService) {}

  // Each one asks Crossref or arXiv, and may take an admin's time
  @RateLimit({ limit: 30, windowSeconds: 3600 })
  @Post('paper-submissions')
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(paperSubmissionCreateRequestSchema))
    body: PaperSubmissionCreateRequest,
  ): Promise<PaperSubmissionResponse> {
    return this.submissions.create(userId, body.identifier);
  }

  @Get('paper-submissions/mine')
  listMine(
    @CurrentUser('id') userId: string,
  ): Promise<PaperSubmissionListResponse> {
    return this.submissions.listMine(userId);
  }

  @Delete('paper-submissions/:id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.submissions.remove(userId, id);
  }

  @Get('researchers/:id/papers')
  listOf(
    @CurrentUser('id') viewerId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(researcherPaperListRequestSchema))
    query: ResearcherPaperListRequest,
  ): Promise<ResearcherPaperListResponse> {
    return this.submissions.listOf(viewerId, id, query.cursor);
  }

  @Delete('papers/:id/authorship')
  @HttpCode(204)
  removeAuthorship(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.submissions.removeAuthorship(userId, id);
  }
}
