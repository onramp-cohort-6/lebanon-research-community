import { Controller, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import {
  emailUnsubscribeQuerySchema,
  type EmailUnsubscribeQuery,
  type EmailUnsubscribeResponse,
} from '@repo/contracts';
import { Public, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { EmailPreferencesService } from './email-preferences.service';

/**
 * The link in every consented email. One POST serves the web page's button and
 * RFC 8058 one-click (mail providers POST `List-Unsubscribe=One-Click` here).
 * There is no GET that changes anything: mail apps open links to scan them.
 */
@Controller('email/unsubscribe')
@Public()
@RateLimit({ limit: 20, windowSeconds: 60 })
export class UnsubscribeController {
  constructor(private readonly service: EmailPreferencesService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  unsubscribe(
    @Query(new ZodValidationPipe(emailUnsubscribeQuerySchema))
    query: EmailUnsubscribeQuery,
  ): Promise<EmailUnsubscribeResponse> {
    return this.service.unsubscribe(query.token);
  }
}
