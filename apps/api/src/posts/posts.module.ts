import { Module } from '@nestjs/common';
import { ResearchersModule } from '../researchers/researchers.module';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [ResearchersModule],
  controllers: [PostsController],
  providers: [PostsService],
})
export class PostsModule {}
