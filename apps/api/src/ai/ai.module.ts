import { Global, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AI_PROVIDER } from './ai.constants';
import type { AiProvider } from './ai-provider';
import { FakeAiProvider } from './fake.provider';
import { GeminiAiProvider } from './gemini.provider';

/** Gemini when GEMINI_API_KEY is set; the fake otherwise (never in production: env.ts). */
export function chooseAiProvider(apiKey: string | undefined): AiProvider {
  const logger = new Logger('AiModule');
  if (apiKey) {
    logger.log('AI provider: Gemini');
    return new GeminiAiProvider(apiKey);
  }
  logger.warn('AI provider: fake (GEMINI_API_KEY is not set)');
  return new FakeAiProvider();
}

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: AI_PROVIDER,
      // Read from the config env.ts validated, not process.env
      useFactory: (config: ConfigService) =>
        chooseAiProvider(config.get<string>('GEMINI_API_KEY')),
      inject: [ConfigService],
    },
  ],
  // AiService (metering every call in ai_run) arrives in task-7 part 3
  exports: [AI_PROVIDER],
})
export class AiModule {}
