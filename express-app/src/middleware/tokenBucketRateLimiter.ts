import { NextFunction, Request, Response } from "express";
import { redis } from "../config/redis.js";

const CAPACITY = 10;
const REFILL_RATE = 5;
const TOKEN_COST = 1;
const KEY_TTL_SECONDS = 120;

const tokenBucketScript = `
  local key = KEYS[1]

  local now = tonumber(ARGV[1])
  local capacity = tonumber(ARGV[2])
  local refill_rate = tonumber(ARGV[3])
  local cost = tonumber(ARGV[4])
  local ttl = tonumber(ARGV[5])

  local tokens = redis.call(
    "HGET",
    key,
    "tokens"
  )

  local last_refill = redis.call(
    "HGET",
    key,
    "lastRefill"
  )

  -- First request: initialize bucket
  if tokens == false then
    tokens = capacity
    last_refill = now
  else
    tokens = tonumber(tokens)
    last_refill = tonumber(last_refill)

    -- Calculate elapsed time in seconds
    local elapsed =
      (now - last_refill) / 1000

    -- Calculate newly generated tokens
    local refill =
      elapsed * refill_rate

    -- Never exceed bucket capacity
    tokens = math.min(
      capacity,
      tokens + refill
    )

    -- Update refill timestamp
    last_refill = now
  end

  local allowed = 0

  -- Consume token if available
  if tokens >= cost then
    tokens = tokens - cost
    allowed = 1
  end

  -- Save bucket state
  redis.call(
    "HSET",
    key,
    "tokens",
    tokens,
    "lastRefill",
    last_refill
  )

  redis.call(
    "EXPIRE",
    key,
    ttl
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
				TOKEN_COST.toString(),
				KEY_TTL_SECONDS.toString()
			]
		});

		const [allowed, remainingTokens] = result as [number, number];
		const tokens = Number(remainingTokens);
		const remaining = Math.floor(tokens);

		res.setHeader("RateLimit-Limit", CAPACITY);
		res.setHeader("RateLimit-Remaining", remaining);

		if (Number(allowed) === 0) {
			return res.status(429).json({
				message: "Too many requests"
			});
		}

		next();
	} catch (error) {
		console.error("Token Bucket Rate Limiter Error:", error);

		// Fail open
		next();
	}
}
