import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * The one Redis connection sessions, rate limits and the question limit share.
 * Its own module, so AiModule needs neither AuthModule nor its mail queue:
 * `npm run demo:papers -- embed` starts AiModule without the rest of the app.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: 'REDIS_CLIENT',
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Redis(config.getOrThrow<string>('REDIS_URL')),
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  // Last: running jobs and open requests still use it (WorkerDrainService)
  async onApplicationShutdown() {
    await this.redis.quit();
  }
}
