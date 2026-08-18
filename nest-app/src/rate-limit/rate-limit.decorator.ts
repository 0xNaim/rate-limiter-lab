import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit';

export type RateLimitFailureMode = 'open' | 'closed';

export interface RateLimitOptions {
  limit: number;
  window: number;
  failureMode?: RateLimitFailureMode;
}

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);
