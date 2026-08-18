import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { RedisService } from 'src/redis/redis.service';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  count: number;
  retryAfter: number;
}

const slidingWindowScript = `
  local key = KEYS[1]

  local now = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])
  local request_id = ARGV[4]

  local cutoff = now - window

  -- Remove expired requests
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

  -- Rate limit exceeded
  if current >= limit then

    local oldest = redis.call(
      "ZRANGE",
      key,
      0,
      0,
      "WITHSCORES"
    )

    local oldest_timestamp = 0

    if #oldest > 0 then
      oldest_timestamp = tonumber(oldest[2])
    end

    local retry_after =
      math.max(
        0,
        oldest_timestamp + window - now
      )

    return {
      0,
      current,
      retry_after
    }
  end

  -- Add current request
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
    current + 1,
    0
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

    const [allowed, current, retryAfterMs] = result as [number, number, number];
    const count = Number(current);
    const remaining = Math.max(0, limit - count);
    const retryAfterSeconds = Math.ceil(Number(retryAfterMs) / 1000);

    return {
      allowed: allowed === 1,
      limit,
      remaining,
      count,
      retryAfter: retryAfterSeconds,
    };
  }
}
