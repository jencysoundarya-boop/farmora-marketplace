import { ConfigService } from '@nestjs/config';

export interface AuthRuntimeConfig {
  accessSecret: string;
  refreshSecret: string;
  tokenPepper: string;
  accessExpiresIn: string;
  refreshExpiresIn: string;
  accessExpiresInSeconds: number;
  refreshExpiresInMs: number;
}

function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * multipliers[unit];
}

function requireSecret(config: ConfigService, key: string): string {
  const value = config.get<string>(key) ?? process.env[key];
  if (!value || value.trim().length < 16) {
    throw new Error(
      `Missing or weak security environment variable: ${key} (minimum 16 characters required).`,
    );
  }
  return value.trim();
}

export function loadAuthConfig(config: ConfigService): AuthRuntimeConfig {
  const accessSecret = requireSecret(config, 'JWT_ACCESS_SECRET');
  const refreshSecret = requireSecret(config, 'JWT_REFRESH_SECRET');
  const tokenPepper = requireSecret(config, 'AUTH_TOKEN_PEPPER');
  const accessExpiresIn =
    config.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '15m';
  const refreshExpiresIn =
    config.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';

  const accessExpiresInMs = parseDurationToMs(accessExpiresIn);
  const refreshExpiresInMs = parseDurationToMs(refreshExpiresIn);

  return {
    accessSecret,
    refreshSecret,
    tokenPepper,
    accessExpiresIn,
    refreshExpiresIn,
    accessExpiresInSeconds: Math.floor(accessExpiresInMs / 1000),
    refreshExpiresInMs,
  };
}
