import { NextFunction, Request, Response } from "express";
import { redis } from "../config/redis";

const CAPACITY = 10;
const REFILL_RATE = 5;
const TOKEN_COST = 1;

const tokenBucketScript = `
  local key = KEYS[1]

  local now = tonumber(ARGV[1])
  local capacity = tonumber(ARGV[2])
  local refill_rate = tonumber(ARGV[3])
  local cost = tonumber(ARGV[4])

  local tokens = tonumber(
    redis.call("HGET", key, "tokens")
  )

  local last_refill = tonumber(
    redis.call("HGET", key, "lastRefill")
  )

  if tokens == nil then
    tokens = capacity
  end

  if last_refill == nil then
    last_refill = now
  end

  local elapsed =
    (now - last_refill) / 1000

  local refill =
    elapsed * refill_rate

  tokens = math.min(
    capacity,
    tokens + refill
  )

  local allowed = 0

  if tokens >= cost then
    tokens = tokens - cost
    allowed = 1
  end

  redis.call(
    "HSET",
    key,
    "tokens",
    tokens,
    "lastRefill",
    now
  )

  redis.call(
    "EXPIRE",
    key,
    120
  )

  return {
    allowed,
    tokens
  }
`;

export async function tokenBucketRateLimiter(req: Request, res: Response, next: NextFunction) {
	try {
		const clientIp = req.ip;
		const key = `rate-limit:token:ip:${clientIp}`;
		const now = Date.now();

		const result = await redis.eval(tokenBucketScript, {
			keys: [key],
			arguments: [
				now.toString(),
				CAPACITY.toString(),
				REFILL_RATE.toString(),
				TOKEN_COST.toString()
			]
		});

		const [allowed, remainingTokens] = result as [number, number];
		const remaining = Math.floor(Number(remainingTokens));

		res.setHeader("RateLimit-Limit", CAPACITY);
		res.setHeader("RateLimit-Remaining", remaining);

		if (Number(allowed) === 0) {
			return res.status(429).json({
				message: "Too many requests"
			});
		}

		next();
	} catch (error) {
		console.error("Token bucket rate limiter error:", error);

		// Fail open
		next();
	}
}
