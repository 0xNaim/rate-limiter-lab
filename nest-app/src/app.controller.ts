import { Controller, Get } from '@nestjs/common';
import { RedisService } from './redis/redis.service';

@Controller()
export class AppController {
  constructor(private readonly redisService: RedisService) {}

  @Get('redis-test')
  async redisTest() {
    const redis = this.redisService.getClient();

    await redis.set('nestjs:test', 'Hello from NestJS!');
    const value = await redis.get('nestjs:test');

    return { message: value };
  }
}
