import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { ResearchersModule } from '../researchers/researchers.module';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';

@Module({
  imports: [MailModule, ResearchersModule],
  controllers: [InvitationsController],
  providers: [InvitationsService],
})
export class InvitationsModule {}
