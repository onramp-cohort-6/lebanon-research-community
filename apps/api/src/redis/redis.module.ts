import { Inject, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * The one Redis connection sessions, rate limits and the question limit share.
 * Its own module, so AiModule needs neither AuthModule nor its mail queue:
 * `npm run demo:papers -- embed` starts AiModule without the rest of the app.
 */
@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        return new Redis(process.env.REDIS_URL);
      },
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
