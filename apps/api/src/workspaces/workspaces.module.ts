import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ResearchersModule } from '../researchers/researchers.module';
import { ClubRatingsService } from './club-ratings.service';
import { ClubsController } from './clubs.controller';
import { ClubsService } from './clubs.service';
import { JoinRequestsService } from './join-requests.service';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [NotificationsModule, ResearchersModule],
  controllers: [ClubsController, WorkspacesController],
  providers: [
    ClubRatingsService,
    ClubsService,
    JoinRequestsService,
    WorkspacesService,
  ],
  exports: [ClubsService],
})
export class WorkspacesModule {}
