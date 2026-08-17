import { Controller, Get, UseGuards } from '@nestjs/common';
import { RateLimitGuard } from './rate-limit/rate-limit.guard';
import { RedisService } from './redis/redis.service';

@Controller()
export class AppController {
  constructor(private readonly redisService: RedisService) {}

  @UseGuards(RateLimitGuard)
  @Get('rate-test')
  rateTest() {
    return {
      message: 'Request allowed',
    };
  }
}
