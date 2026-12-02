import { Module, type OnApplicationBootstrap, type OnApplicationShutdown, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config';
import { closeDatabase, openDatabase } from './db';
import { Partitions } from './partitions';

/**
 * Owns the pool's lifetime. Opening it connects nothing, so the service starts
 * with its database down (FR-025). It closes after every `onModuleDestroy`, so
 * the consumer and partition maintenance have stopped first.
 */
@Module({ providers: [Partitions], exports: [Partitions] })
export class DatabaseModule implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy, OnApplicationShutdown {
  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly partitions: Partitions,
  ) {}

  onModuleInit(): void {
    openDatabase(this.config.get('DATABASE_URL', { infer: true }));
  }

  onApplicationBootstrap(): Promise<void> {
    return this.partitions.start();
  }

  onModuleDestroy(): void {
    this.partitions.stop();
  }

  onApplicationShutdown(): Promise<void> {
    return closeDatabase();
  }
}
