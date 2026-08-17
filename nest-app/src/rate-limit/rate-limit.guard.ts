import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { RedisService } from 'src/redis/redis.service';
import { RATE_LIMIT_KEY, RateLimitOptions } from './rate-limit.decorator';

const slidingWindowScript = `
  local key = KEYS[1]

  local now = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])
  local request_id = ARGV[4]

  local cutoff = now - window

  redis.call(
    "ZREMRANGEBYSCORE",
    key,
    0,
    cutoff
  )

  local current = redis.call(
    "ZCARD",
    key
  )

  if current >= limit then
    return {
      0,
      current
    }
  end

  redis.call(
    "ZADD",
    key,
    now,
    request_id
  )

  redis.call(
    "EXPIRE",
    key,
    window
  )

  return {
    1,
    current + 1
  }
  `;

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.get<RateLimitOptions>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );

    if (!options) {
      return true; // No rate limit applied
    }

    const { limit, window } = options;

    const windowMs = window * 1000; // Convert window from seconds to milliseconds
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const redis = this.redisService.getClient();

    const clientIp = request.ip;
    const requestId = randomUUID();
    const key = `rate-limit:nest:ip:${clientIp}`;
    const now = Date.now();

    const result = await redis.eval(slidingWindowScript, {
      keys: [key],
      arguments: [
        now.toString(),
        windowMs.toString(),
        limit.toString(),
        requestId,
      ],
    });

    const [allowed, current] = result as [number, number];
    const count = Number(current);
    const remaining = Math.max(0, limit - count);
    const resetTime = now + window * 1000;

    response.setHeader('X-RateLimit-Limit', limit);
    response.setHeader('X-RateLimit-Remaining', remaining);
    response.setHeader('X-RateLimit-Reset', Math.floor(resetTime / 1000));

    console.log({
      ip: clientIp,
      key,
      limit,
      window,
      allowed,
      count,
      remaining,
    });

    if (Number(allowed) === 0) {
      throw new HttpException(
        'Too Many Requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
