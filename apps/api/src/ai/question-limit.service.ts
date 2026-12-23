import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { TooManyRequestsException } from '../common/exceptions';
import { QUESTIONS_PER_HOUR } from './ai.constants';

const HOUR_MS = 60 * 60_000;

/**
 * Drops the questions older than the window, then takes a place or says how
 * many ms until the oldest one leaves. One script, so two questions sent at
 * the same moment cannot both take the last place. The time is Redis's own:
 * the clocks of the API instances may differ.
 */
const TAKE = `
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local window = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local used = redis.call('ZCARD', KEYS[1])
if used >= tonumber(ARGV[1]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, oldest[2] + window - now}
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
return {1, tonumber(ARGV[1]) - used - 1}`;

/** Counts the questions still inside the window, without taking a place. */
const USED = `
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
return redis.call('ZCOUNT', KEYS[1], '(' .. (now - tonumber(ARGV[1])), '+inf')`;

/** A question counted against the hour; give it back if the AI fails. */
export interface QuestionPlace {
  id: string;
  remaining: number; // questions left this hour when it was taken
}

/**
 * The 20 AI questions an hour each member has in each club (task-28,
 * PROJECT_CONTEXT.md 4.6). A set of the last hour's questions, not the
 * fixed-window counter of RateLimitService: a question whose answer fails is
 * removed by its id, so giving it back late or twice cannot lower the count of
 * a newer hour. A Redis failure throws: the limit protects the AI spend.
 */
@Injectable()
export class QuestionLimitService {
  private readonly logger = new Logger(QuestionLimitService.name);

  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  /** Counts a question before it is asked; 429 with the wait once none is left. */
  async take(scope: WorkspaceScope): Promise<QuestionPlace> {
    const id = randomUUID();
    const [taken, value] = (await this.redis.eval(
      TAKE,
      1,
      keyOf(scope),
      QUESTIONS_PER_HOUR,
      HOUR_MS,
      id,
    )) as [number, number];
    if (taken === 1) return { id, remaining: value };

    const seconds = Math.max(Math.ceil(value / 1000), 1);
    const minutes = Math.ceil(seconds / 60);
    this.logger.log(
      `user ${scope.userId} reached the hourly question limit in workspace ${scope.workspaceId}`,
    );
    throw new TooManyRequestsException(
      `You have asked ${QUESTIONS_PER_HOUR} questions in this club in the last hour. You can ask again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      seconds,
    );
  }

  /**
   * The questions left now: others may have been asked, given back or aged out
   * since this one was taken. Never throws: an answer already written is worth
   * more than an exact number, so without Redis it is the number at the start.
   */
  async left(scope: WorkspaceScope, place: QuestionPlace): Promise<number> {
    try {
      const used = (await this.redis.eval(
        USED,
        1,
        keyOf(scope),
        HOUR_MS,
      )) as number;
      return Math.max(QUESTIONS_PER_HOUR - used, 0);
    } catch (error) {
      this.logger.warn(
        `could not count the questions left of user ${scope.userId}: ${String(error)}`,
      );
      return place.remaining;
    }
  }

  /** A failed try does not count. Never throws: the member still gets the error that caused it. */
  async giveBack(scope: WorkspaceScope, id: string): Promise<void> {
    try {
      await this.redis.zrem(keyOf(scope), id);
    } catch (error) {
      this.logger.warn(
        `could not give back question ${id} of user ${scope.userId}: ${String(error)}`,
      );
    }
  }
}

const keyOf = (scope: WorkspaceScope) =>
  `ai-questions:${scope.workspaceId}:${scope.userId}`;
