import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  RATE_LIMIT_KEY,
  SKIP_RATE_LIMIT_KEY,
  type SkipRateLimitOptions,
} from '../decorators';
import { clientKey } from '../client-ip';
import {
  API_RATE_LIMITS,
  TOO_MANY_REQUESTS,
  type ApiRateLimits,
  type RateLimitRule,
} from '../rate-limit.constants';
import { RateLimitService } from '../rate-limit.service';
import type { AuthenticatedRequest } from './auth.guard';

/** The route's @SkipRateLimit() options, or undefined when it has none. */
function skipOptions(reflector: Reflector, context: ExecutionContext) {
  return reflector.getAllAndOverride<SkipRateLimitOptions | undefined>(
    SKIP_RATE_LIMIT_KEY,
    [context.getHandler(), context.getClass()],
  );
}

/**
 * First of the global guards: counts every request per client IP, before
 * AuthGuard reads the session, so a flood of requests with made-up cookies
 * is stopped before it costs a database query each.
 */
@Injectable()
export class IpRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
    @Inject(API_RATE_LIMITS) private readonly limits: ApiRateLimits,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = skipOptions(this.reflector, context);
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const ip = clientKey(request.ip);
    if (skip) {
      // The route's own per-IP limit, apart from the API-wide one
      if (skip.perIp) {
        const route = `${context.getClass().name}.${context.getHandler().name}`;
        await this.rateLimit.consumeLeniently(
          `route:${route}:ip:${ip}`,
          skip.perIp.limit,
          skip.perIp.windowSeconds,
          TOO_MANY_REQUESTS,
        );
      }
      return true;
    }
    const { limit, windowSeconds } = this.limits.perIp;
    await this.rateLimit.consumeLeniently(
      `api:ip:${ip}`,
      limit,
      windowSeconds,
      TOO_MANY_REQUESTS,
    );
    return true;
  }
}

/**
 * Runs right after AuthGuard: counts each signed-in request per user, then a
 * route's own `@RateLimit()`, per user or per IP when signed out. Before the
 * workspace guard, so an over-limit user costs no membership lookup.
 */
@Injectable()
export class UserRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
    @Inject(API_RATE_LIMITS) private readonly limits: ApiRateLimits,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (skipOptions(this.reflector, context)) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const caller = request.user
      ? `user:${request.user.id}`
      : `ip:${clientKey(request.ip)}`;

    if (request.user) {
      const { limit, windowSeconds } = this.limits.perUser;
      await this.rateLimit.consumeLeniently(
        `api:${caller}`,
        limit,
        windowSeconds,
        TOO_MANY_REQUESTS,
      );
    }

    const route = this.routeRule(context);
    if (route) {
      await this.rateLimit.consumeLeniently(
        `route:${route.bucket}:${caller}`,
        route.rule.limit,
        route.rule.windowSeconds,
        TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  /** The route's own limit, counted per handler, or per controller when set there. */
  private routeRule(context: ExecutionContext) {
    const handler = context.getHandler();
    const controller = context.getClass();
    const onHandler = this.reflector.get<RateLimitRule | undefined>(
      RATE_LIMIT_KEY,
      handler,
    );
    if (onHandler) {
      return { rule: onHandler, bucket: `${controller.name}.${handler.name}` };
    }
    const onController = this.reflector.get<RateLimitRule | undefined>(
      RATE_LIMIT_KEY,
      controller,
    );
    return onController
      ? { rule: onController, bucket: controller.name }
      : undefined;
  }
}
