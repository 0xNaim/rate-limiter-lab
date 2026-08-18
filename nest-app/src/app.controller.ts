import { Controller, Get, Post, UseGuards } from '@nestjs/common';

import { RateLimit } from './rate-limit/rate-limit.decorator';
import { RateLimitGuard } from './rate-limit/rate-limit.guard';

@Controller()
export class AppController {
  @Get()
  hello() {
    return {
      message: 'Hello World',
    };
  }

  @UseGuards(RateLimitGuard)
  @RateLimit({
    limit: 10,
    window: 60,
    failureMode: 'closed',
  })
  @Post('upload')
  upload() {
    return {
      message: 'Upload allowed',
    };
  }

  @UseGuards(RateLimitGuard)
  @RateLimit({
    limit: 5,
    window: 60,
    failureMode: 'closed',
  })
  @Post('login')
  login() {
    return {
      message: 'Login allowed',
    };
  }

  @UseGuards(RateLimitGuard)
  @RateLimit({
    limit: 100,
    window: 60,
    failureMode: 'open',
  })
  @Get('products')
  products() {
    return {
      message: 'Products returned',
    };
  }
}
