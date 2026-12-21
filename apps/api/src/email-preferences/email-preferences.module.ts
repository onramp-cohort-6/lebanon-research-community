import { Module } from '@nestjs/common';
import { EmailPreferencesController } from './email-preferences.controller';
import { UnsubscribeController } from './unsubscribe.controller';
import { UnsubscribeLinks } from '../mail/unsubscribe-links';
import { EmailPreferencesService } from './email-preferences.service';

@Module({
  controllers: [EmailPreferencesController, UnsubscribeController],
  // UnsubscribeLinks needs only env, so this module does not import MailModule
  providers: [EmailPreferencesService, UnsubscribeLinks],
  exports: [EmailPreferencesService],
})
export class EmailPreferencesModule {}
