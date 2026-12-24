import { Controller, Get } from '@nestjs/common';
import type { TopicListResponse } from '@repo/contracts';
import { TopicsService } from './topics.service';

@Controller('topics')
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  @Get()
  list(): Promise<TopicListResponse> {
    return this.topics.list();
  }
}
