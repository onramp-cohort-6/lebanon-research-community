import { Module } from '@nestjs/common';
import { ResearchersModule } from '../researchers/researchers.module';
import { PostEngagementController } from './post-engagement.controller';
import { PostEngagementService } from './post-engagement.service';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [ResearchersModule],
  controllers: [PostsController, PostEngagementController],
  providers: [PostsService, PostEngagementService],
})
export class PostsModule {}
