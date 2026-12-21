import { Controller, Get, HttpCode, Put } from '@nestjs/common';
import type { User } from '@repo/db';
import type { NotificationListResponse } from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { NotificationsService } from './notifications.service';

@Controller('me/notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: User): Promise<NotificationListResponse> {
    return this.service.list(user.id);
  }

  @Put('read')
  @HttpCode(204)
  async markAllRead(@CurrentUser() user: User): Promise<void> {
    await this.service.markAllRead(user.id);
  }
}
