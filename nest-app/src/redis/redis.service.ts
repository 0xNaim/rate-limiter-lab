import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly client: RedisClientType;

  constructor(private readonly configService: ConfigService) {
    this.client = createClient({
      url: this.configService.getOrThrow<string>('REDIS_URL'),

      socket: {
        reconnectStrategy: (retries) => {
          const delay = Math.min(100 * 2 ** retries, 3000);
          const jitter = Math.floor(Math.random() * 200);
          const reconnectDelay = delay + jitter;

          console.warn(
            `Redis reconnect attempt ${retries + 1}, retrying in ${reconnectDelay}ms`,
          );

          return reconnectDelay;
        },
      },
    });

    this.registerEventHandlers();
  }

  private registerEventHandlers() {
    this.client.on('connect', () => {
      console.log('Redis connecting...');
    });

    this.client.on('ready', () => {
      console.log('Redis connection ready');
    });

    this.client.on('reconnecting', () => {
      console.warn('Redis reconnecting...');
    });

    this.client.on('end', () => {
      console.warn('Redis connection closed');
    });

    this.client.on('error', (error) => {
      console.error('Redis Client Error:', error);
    });
  }

  async onModuleInit() {
    try {
      await this.client.connect();

      console.log('Redis connected successfully');
    } catch (error) {
      console.error(
        'Initial Redis connection failed:',
        error instanceof Error ? error.message : error,
      );
    }
  }

  async onModuleDestroy() {
    if (this.client.isOpen) {
      await this.client.quit();

      console.log('Redis disconnected');
    }
  }

  getClient() {
    return this.client;
  }

  isReady(): boolean {
    return this.client.isReady;
  }
}
