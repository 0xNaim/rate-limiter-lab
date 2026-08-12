import { NextFunction, Request, Response } from "express";

import { redis } from "../config/redis.js";

const LIMIT = 5;
const WINDOW_SECONDS = 60;

const rateLimitScript = `
  local current = redis.call("INCR", KEYS[1])

  if current == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
  end

  return current
`;

export async function rateLimiter(req: Request, res: Response, next: NextFunction) {
	try {
		const clientIp = req.ip;

		const key = `rate-limit:api:ip:${clientIp}`;

		const result = await redis.eval(rateLimitScript, {
			keys: [key],
			arguments: [WINDOW_SECONDS.toString()]
		});

		const count = Number(result);

		// Remaining requests
		const remaining = Math.max(0, LIMIT - count);

		// How many seconds until the current window expires
		const reset = await redis.ttl(key);

		// Rate limit header
		res.setHeader("RateLimit-Limit", LIMIT);
		res.setHeader("RateLimit-Remaining", remaining);
		res.setHeader("RateLimit-Reset", Math.max(0, reset));

		// Limit exceeded
		if (count > LIMIT) {
			const retryAfter = Math.max(0, reset);

			res.setHeader("Retry-After", retryAfter);

			return res.status(429).json({
				message: "Too many requests",
				retryAfter
			});
		}

		next();
	} catch (error) {
		console.error("Rate limiter error: ", error);

		next();
	}
}
