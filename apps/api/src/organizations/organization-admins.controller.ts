import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  organizationAdminsUpdateRequestSchema,
  type OrganizationAdminListResponse,
  type OrganizationAdminsUpdateRequest,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { OrganizationAdminsService } from './organization-admins.service';

// An institution's own admins. Separate from OrganizationsController, which is
// the platform admin's; who may call these is checked in the service.
@Controller('organizations/:id/admins')
export class OrganizationAdminsController {
  constructor(private readonly admins: OrganizationAdminsService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrganizationAdminListResponse> {
    return this.admins.list(userId, id);
  }

  @Put()
  set(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(organizationAdminsUpdateRequestSchema))
    body: OrganizationAdminsUpdateRequest,
  ): Promise<OrganizationAdminListResponse> {
    return this.admins.set(userId, id, body);
  }
}
