import { Module } from '@nestjs/common';
import { RedisModule } from 'src/redis/redis.module';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitService } from './rate-limit/rate-limit.service';

@Module({
  imports: [RedisModule],
  providers: [RateLimitGuard, RateLimitService],
  exports: [RateLimitGuard, RateLimitService],
})
export class RateLimitModule {}
