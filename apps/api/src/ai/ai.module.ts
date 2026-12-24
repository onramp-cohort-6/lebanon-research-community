import { Global, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisModule } from '../redis/redis.module';
import { AI_PROVIDER } from './ai.constants';
import type { AiProvider } from './ai-provider';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { FakeAiProvider } from './fake.provider';
import { GeminiAiProvider } from './gemini.provider';
import { QuestionLimitService } from './question-limit.service';

/**
 * Gemini when GEMINI_API_KEY is set; the fake otherwise (never in production:
 * env.ts). Tests always get the fake: they load apps/api/.env, so a
 * developer's real key would make them call Gemini and pay for it.
 */
export function chooseAiProvider(
  apiKey: string | undefined,
  nodeEnv?: string,
): AiProvider {
  const logger = new Logger('AiModule');
  if (nodeEnv === 'test') return new FakeAiProvider();
  if (apiKey) {
    logger.log('AI provider: Gemini');
    return new GeminiAiProvider(apiKey);
  }
  logger.warn('AI provider: fake (GEMINI_API_KEY is not set)');
  return new FakeAiProvider();
}

@Global()
@Module({
  imports: [ConfigModule, RedisModule],
  controllers: [AiController],
  providers: [
    {
      provide: AI_PROVIDER,
      // Read from the config env.ts validated, not process.env
      useFactory: (config: ConfigService) =>
        chooseAiProvider(
          config.get<string>('GEMINI_API_KEY'),
          config.get<string>('NODE_ENV'),
        ),
      inject: [ConfigService],
    },
    AiService,
    QuestionLimitService,
  ],
  exports: [AiService, QuestionLimitService],
})
export class AiModule {}
