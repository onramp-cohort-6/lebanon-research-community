import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { InstitutionsController } from './institutions.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  controllers: [OrganizationsController, InstitutionsController],
  providers: [OrganizationsService],
})
export class OrganizationsModule {}
