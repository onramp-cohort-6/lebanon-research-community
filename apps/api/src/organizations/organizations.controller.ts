import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { PlatformAdmin, CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import type { User } from '@repo/db';
import {
  organizationListRequestSchema,
  type OrganizationListRequest,
  type OrganizationListResponse,
  type OrganizationDetailResponse,
  type OrganizationActionResponse,
} from '@repo/contracts';

// The platform admin's console: institution requests and their review
@PlatformAdmin()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  async findAll(
    @Query(new ZodValidationPipe(organizationListRequestSchema))
    query: OrganizationListRequest,
  ): Promise<OrganizationListResponse> {
    return this.organizationsService.findAll(query);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrganizationDetailResponse> {
    return this.organizationsService.findOne(id);
  }

  @Patch(':id/approve')
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<OrganizationActionResponse> {
    const organization = await this.organizationsService.approve(id, user.id);
    return {
      message: 'Institution approved',
      organization,
    };
  }

  @Patch(':id/reject')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<OrganizationActionResponse> {
    const organization = await this.organizationsService.reject(id, user.id);
    return {
      message: 'Institution request rejected',
      organization,
    };
  }
}
