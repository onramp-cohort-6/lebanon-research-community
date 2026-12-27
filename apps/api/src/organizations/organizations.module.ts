import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { InstitutionsController } from './institutions.controller';
import { OrganizationsService } from './organizations.service';
import { OrganizationAdminsController } from './organization-admins.controller';
import { OrganizationAdminsService } from './organization-admins.service';
import { RankingModule } from '../ranking/ranking.module';

@Module({
  imports: [RankingModule],
  controllers: [
    OrganizationsController,
    InstitutionsController,
    OrganizationAdminsController,
  ],
  providers: [OrganizationsService, OrganizationAdminsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
