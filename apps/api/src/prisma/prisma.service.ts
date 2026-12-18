import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pool: Pool;

  constructor(@Optional() configService?: ConfigService) {
    const configuredUrl =
      configService?.get<string>('DATABASE_URL') ?? process.env.DATABASE_URL;
    if (process.env.NODE_ENV === 'production' && !configuredUrl?.trim()) {
      throw new Error('DATABASE_URL is required in production mode.');
    }

    const connectionString =
      configuredUrl?.trim() ||
      'postgresql://postgres:postgres@localhost:5432/farmora?schema=public';

    const poolMax = Number(
      configService?.get<string>('DATABASE_POOL_MAX') ??
        process.env.DATABASE_POOL_MAX ??
        15,
    );
    const useSsl =
      (configService?.get<string>('DATABASE_SSL') ??
        process.env.DATABASE_SSL) === 'true';

    const pool = new Pool({
      connectionString,
      max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ...(useSsl
        ? {
            ssl: {
              rejectUnauthorized:
                process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
            },
          }
        : {}),
    });

    const adapter = new PrismaPg(pool);
    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      return;
    }
    try {
      await this.$connect();
    } catch {
      // Allow API startup even if PostgreSQL is offline; /health reports degraded status.
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end().catch(() => undefined);
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
