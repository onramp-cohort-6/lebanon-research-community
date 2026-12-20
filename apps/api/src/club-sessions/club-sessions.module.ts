import { Module } from '@nestjs/common';
import { ClubSessionsController } from './club-sessions.controller';
import { ClubSessionsService } from './club-sessions.service';

@Module({
  controllers: [ClubSessionsController],
  providers: [ClubSessionsService],
})
export class ClubSessionsModule {}
