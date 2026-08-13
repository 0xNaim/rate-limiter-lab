import { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { redis } from "../config/redis.js";

const LIMIT = 5;
const WINDOW_SECONDS = 60;
const WINDOW_MS = WINDOW_SECONDS * 1000;

const slidingWindowScript = `
  local key = KEYS[1]

  local now = tonumber(ARGV[1])
  local window_ms = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])
  local request_id = ARGV[4]

  -- Calculate the beginning of the sliding window
  local cutoff = now - window_ms

  -- Remove requests older than the window
  redis.call(
    "ZREMRANGEBYSCORE",
    key,
    0,
    cutoff
  )

  -- Count requests inside the current window
  local current = redis.call(
    "ZCARD",
    key
  )

  -- Rate limit exceeded
  if current >= limit then
    return {
      0,
      current
    }
  end

  -- Add current request
  redis.call(
    "ZADD",
    key,
    now,
    request_id
  )

  -- Keep Redis key alive
  redis.call(
    "EXPIRE",
    key,
    ${WINDOW_SECONDS}
  )

  return {
    1,
    current + 1
  }
`;

export async function slidingWindowRateLimiter(req: Request, res: Response, next: NextFunction) {
	try {
		const clientIp = req.ip;
		const key = `rate-limit:sliding:ip:${clientIp}`;
		const now = Date.now();
		const requestId = randomUUID();

		const result = await redis.eval(slidingWindowScript, {
			keys: [key],
			arguments: [now.toString(), WINDOW_MS.toString(), LIMIT.toString(), requestId]
		});

		const [allowed, current] = result as [number, number];
		const count = Number(current);
		const remaining = Math.max(0, LIMIT - count);

		res.setHeader("RateLimit-Limit", LIMIT);
		res.setHeader("RateLimit-Remaining", remaining);

		if (Number(allowed) === 0) {
			const retryAfter = await redis.ttl(key);

			res.setHeader("Retry-After", Math.max(0, retryAfter));

			return res.status(429).json({
				message: "Too many requests",
				retryAfter: Math.max(0, retryAfter)
			});
		}

		next();
	} catch (error) {
		console.error("Sliding window rate limiter error:", error);

		// Fail open
		next();
	}
}
