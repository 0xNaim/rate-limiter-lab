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
        reconnectStrategy: false,
      },
    });

    this.client.on('connect', () => {
      console.log('Redis connecting...');
    });

    this.client.on('ready', () => {
      console.log('Redis ready');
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

      console.log('Redis connected');
    } catch (error) {
      console.error(
        'Redis connection failed:',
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

  async ensureConnection(): Promise<void> {
    if (this.client.isReady) {
      return;
    }

    if (this.client.isOpen) {
      return;
    }

    try {
      await this.client.connect();

      console.log('Redis reconnected');
    } catch (error) {
      console.error(
        'Redis reconnect failed:',
        error instanceof Error ? error.message : error,
      );

      throw error;
    }
  }
}
