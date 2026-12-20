import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import type { User } from '@repo/db';
import {
  emailPreferencesUpdateRequestSchema,
  type EmailPreferencesResponse,
  type EmailPreferencesUpdateRequest,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { EmailPreferencesService } from './email-preferences.service';

@Controller('me/email-preferences')
export class EmailPreferencesController {
  constructor(private readonly service: EmailPreferencesService) {}

  @Get()
  get(@CurrentUser() user: User): Promise<EmailPreferencesResponse> {
    return this.service.get(user.id);
  }

  @Put()
  update(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(emailPreferencesUpdateRequestSchema))
    body: EmailPreferencesUpdateRequest,
  ): Promise<EmailPreferencesResponse> {
    return this.service.update(user.id, body);
  }

  @Post('dismiss')
  @HttpCode(204)
  async dismiss(@CurrentUser() user: User): Promise<void> {
    await this.service.markPrompted(user.id);
  }

  /**
   * The popover was shown. Recorded at once, so a person who ignores it and
   * reloads is not asked again for 60 days; the open card still takes an
   * answer.
   */
  @Post('shown')
  @HttpCode(204)
  async shown(@CurrentUser() user: User): Promise<void> {
    await this.service.markPrompted(user.id);
  }
}
