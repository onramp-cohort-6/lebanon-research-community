import { Controller, Get } from '@nestjs/common';
import type { InstitutionListResponse } from '@repo/contracts';
import { OrganizationsService } from './organizations.service';

// The public side of organizations: every signed-in user can list them.
// The /organizations routes are the platform admin's console.
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  findActive(): Promise<InstitutionListResponse> {
    return this.organizationsService.findActive();
  }
}
