import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { RedisService } from 'src/redis/redis.service';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  count: number;
}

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
    math.ceil(window / 1000)
  )

  return {
    1,
    current + 1
  }
`;

@Injectable()
export class RateLimitService {
  constructor(private readonly redisService: RedisService) {}

  async check(
    identity: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult> {
    await this.redisService.ensureConnection();
    const redis = this.redisService.getClient();

    const key = `rate-limit:nest:${identity}`;
    const now = Date.now();
    const windowMs = windowSeconds * 1000;
    const requestId = randomUUID();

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

    return {
      allowed: allowed === 1,
      limit,
      remaining,
      count,
    };
  }
}
