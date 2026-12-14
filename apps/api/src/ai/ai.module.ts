import { Global, Logger, Module } from '@nestjs/common';
import { AI_PROVIDER } from './ai.constants';
import type { AiProvider } from './ai-provider';
import { AiService } from './ai.service';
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
  providers: [
    {
      provide: AI_PROVIDER,
      useFactory: () => chooseAiProvider(process.env.GEMINI_API_KEY),
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
