import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { DiscoveryModule } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { AchievementsModule } from './achievements/achievements.module';
import { UsersModule } from './users/users.module';
import { EmailPreferencesModule } from './email-preferences/email-preferences.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ResearchersModule } from './researchers/researchers.module';
import { ConnectionsModule } from './connections/connections.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { ClubSessionsModule } from './club-sessions/club-sessions.module';
import { InvitationsModule } from './invitations/invitations.module';
import { StorageModule } from './storage/storage.module';
import { FilesModule } from './files/files.module';
import { PapersModule } from './papers/papers.module';
import { PaperNotesModule } from './paper-notes/paper-notes.module';
import { CatalogModule } from './catalog/catalog.module';
import { CollectionsModule } from './collections/collections.module';
import { DatabaseModule } from './database/database.module';
import { AiModule } from './ai/ai.module';
import { RankingModule } from './ranking/ranking.module';
import { ClubUpdatesModule } from './club-updates/club-updates.module';
import { WorkerDrainService } from './queue/worker-drain.service';
import { TopicsModule } from './topics/topics.module';
import { SuggestModule } from './suggest/suggest.module';
import { SearchModule } from './search/search.module';
import { PostsModule } from './posts/posts.module';
import { PublishingModule } from './publishing/publishing.module';
import { validateEnv } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL,
      },
    }),
    DiscoveryModule,
    DatabaseModule,
    AuthModule,
    MailModule,
    OrganizationsModule,
    AchievementsModule,
    UsersModule,
    EmailPreferencesModule,
    NotificationsModule,
    ResearchersModule,
    ConnectionsModule,
    WorkspacesModule,
    ClubSessionsModule,
    InvitationsModule,
    StorageModule,
    FilesModule,
    PapersModule,
    PaperNotesModule,
    CollectionsModule,
    CatalogModule,
    AiModule,
    RankingModule,
    ClubUpdatesModule,
    TopicsModule,
    SearchModule,
    SuggestModule,
    PostsModule,
    PublishingModule,
  ],
  controllers: [AppController],
  providers: [AppService, WorkerDrainService],
})
export class AppModule {}
