import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaperReviewsController } from './paper-reviews.controller';
import { PaperReviewsService } from './paper-reviews.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PaperReviewsController],
  providers: [PaperReviewsService],
})
export class PublishingModule {}
