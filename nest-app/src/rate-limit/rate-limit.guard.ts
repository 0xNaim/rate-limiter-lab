/* eslint-disable @typescript-eslint/no-unsafe-enum-comparison */
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { RATE_LIMIT_KEY, RateLimitOptions } from './rate-limit.decorator';
import { RateLimitService } from './rate-limit.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitService: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.get<RateLimitOptions>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );

    if (!options) {
      return true; // No rate limit applied
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const clientIp = request.ip;
    const identity = `id:${clientIp}`;

    try {
      const result = await this.rateLimitService.check(
        identity,
        options.limit,
        options.window,
      );

      response.setHeader('X-RateLimit-Limit', result.limit);
      response.setHeader('X-RateLimit-Remaining', result.remaining);

      console.log({
        identity,
        limit: result.limit,
        count: result.count,
        remaining: result.remaining,
      });

      if (!result.allowed) {
        response.setHeader('Retry-After', result.retryAfter);

        throw new HttpException(
          'Too Many Requests',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      return true;
    } catch (error) {
      // If this is already our 429, don't convert it into 503
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.TOO_MANY_REQUESTS
      ) {
        throw error;
      }

      // Redis / infrastructure failure
      console.error('Rate limiter infrastructure error: ', error);

      if (options.failureMode === 'open') {
        console.warn('Rate limiter: FAIL OPEN');
        return true;
      }

      // Fail closed
      console.error('Rate limiter: FAIL CLOSED');

      throw new HttpException(
        'Rate limiter temporarily unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
