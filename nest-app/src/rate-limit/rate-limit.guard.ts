import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { RedisService } from 'src/redis/redis.service';

const LIMIT = 5;
const WINDOW_SECONDS = 60;
const WINDOW_MS = WINDOW_SECONDS * 1000;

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
  constructor(private readonly redisService: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const redis = this.redisService.getClient();

    const clientIp = request.ip;
    const requestId = randomUUID();
    const key = `rate-limit:nest:ip:${clientIp}`;
    const now = Date.now();

    const result = await redis.eval(slidingWindowScript, {
      keys: [key],
      arguments: [
        now.toString(),
        WINDOW_MS.toString(),
        LIMIT.toString(),
        requestId,
      ],
    });

    const [allowed, current] = result as [number, number];
    const count = Number(current);
    const remaining = Math.max(0, LIMIT - count);

    console.log({
      ip: clientIp,
      key,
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
