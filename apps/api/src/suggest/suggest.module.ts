import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { ResearchersModule } from '../researchers/researchers.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { SuggestController } from './suggest.controller';
import { SuggestService } from './suggest.service';

// Apart from SearchModule, which these four modules use themselves
@Module({
  imports: [
    CatalogModule,
    OrganizationsModule,
    ResearchersModule,
    WorkspacesModule,
  ],
  controllers: [SuggestController],
  providers: [SuggestService],
})
export class SuggestModule {}
