/* eslint-disable @typescript-eslint/no-unsafe-enum-comparison */
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import {
  RATE_LIMIT_KEY,
  RateLimitIdentity,
  RateLimitOptions,
} from './rate-limit.decorator';
import { RateLimitService } from './rate-limit.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitService: RateLimitService,
  ) {}

  private getIdentity(
    request: Request,
    identityType: RateLimitIdentity,
  ): string {
    switch (identityType) {
      case 'ip':
        return `ip:${request.ip}`;

      // case 'user': {
      //   const user = request.user;

      //   if (!user?.id) {
      //     throw new UnauthorizedException('User authentication required');
      //   }

      //   return `user:${user.id}`;
      // }

      case 'apiKey': {
        const raw = request.headers['x-api-key'];
        const apiKey = Array.isArray(raw) ? raw[0] : raw;

        if (!apiKey) {
          throw new UnauthorizedException('API key required');
        }

        return `apikey:${apiKey}`;
      }

      default:
        throw new Error('Unsupported rate limit identity');
    }
  }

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
    const identity = this.getIdentity(request, options.identity);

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
