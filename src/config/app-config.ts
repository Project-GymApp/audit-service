import { applyDecorators } from '@nestjs/common';
import { Type, plainToInstance } from 'class-transformer';
import { IsInt, IsString, Max, Min, MinLength, ValidateBy, validateSync } from 'class-validator';

/**
 * Every variable is validated at start; the service refuses to run on a missing
 * or malformed one and never guesses a URL. An error names the variable, never
 * its value: a database URL carries a password.
 */
const IsUrl = () =>
  ValidateBy({ name: 'isUrl', validator: { validate: (v) => typeof v === 'string' && URL.canParse(v) } });

const PositiveInt = () => applyDecorators(Type(() => Number), IsInt(), Min(1));
const Port = () => applyDecorators(PositiveInt(), Max(65535));

export class AppConfig {
  // --- Database: the app connects as audit_app (INSERT, SELECT); migrations as audit_owner.
  @IsUrl() DATABASE_URL!: string;
  @IsUrl() MIGRATION_DATABASE_URL!: string;

  @IsString() @MinLength(1) BROKER_URL!: string;
  @PositiveInt() @Max(1000) CONSUMER_PREFETCH = 50;

  // --- C17 (001 C21): service tokens are verified locally against Auth's key set.
  @IsUrl() AUTH_JWKS_URL!: string;

  // --- Partitions (research R-205)
  @PositiveInt() PARTITION_MAINTENANCE_INTERVAL_MS = 86_400_000;

  // --- Ports (research R-201). No operator port.
  @Port() APP_PORT = 8085;
  @Port() MANAGEMENT_PORT = 8185;
}

// Class fields use define semantics (ES2022+), so every declared variable is an own key.
const KEYS = new Set(Object.keys(new AppConfig()));

/** Validates `env` into an AppConfig, or throws naming the variables at fault - never their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const declared = Object.fromEntries(Object.entries(env).filter(([k]) => KEYS.has(k)));
  const config = plainToInstance(AppConfig, declared, { exposeDefaultValues: true });
  const issues = validateSync(config).map((e) => `${e.property}: ${Object.keys(e.constraints ?? {}).join(', ')}`);
  if (config.APP_PORT === config.MANAGEMENT_PORT) issues.push('MANAGEMENT_PORT: ports must differ');
  if (issues.length) throw new Error(`Invalid configuration - ${issues.join('; ')}`);
  return config;
}
