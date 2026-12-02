import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ApiError } from '../common/error.filter';
import type { AppConfig } from '../config/app-config';
import { setContextTenant } from '../observability/correlation';
import { UUID } from '../recording/envelope';

/** This service's id: the `aud` of every service token for it (001 C21). */
export const AUDIENCE = 'audit';
export const SCOPE = 'audit:activity-read';
export const TENANT_HEADER = 'x-virtue-tenant-id';

/** The gym a verified caller named, attached to the request. */
export interface ScopedRequest extends Request {
  tenantId?: string;
}

/**
 * C21's verification, locally against Auth's published keys (research R-209):
 * RS256, issuer `virtue-auth`, typ `svc+jwt`, `token_use` service, audience
 * `audit`, 30 s of skew - else 401; the scope - else 403. Only then is the gym
 * header read, so an unauthenticated caller learns nothing from a 400.
 * A staff session fails on typ, audience and token_use alike.
 */
@Injectable()
export class ServiceTokenGuard implements CanActivate {
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: ConfigService<AppConfig, true>) {
    this.keys = createRemoteJWKSet(new URL(config.get('AUTH_JWKS_URL', { infer: true })), { cacheMaxAge: 300_000 });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ScopedRequest>();
    const header = req.header('authorization') ?? '';
    const token = /^Bearer (\S+)$/.exec(header)?.[1];
    if (!token) throw ApiError.unauthorized();

    let payload;
    try {
      ({ payload } = await jwtVerify(token, this.keys, {
        algorithms: ['RS256'],
        issuer: 'virtue-auth',
        audience: AUDIENCE,
        typ: 'svc+jwt',
        clockTolerance: 30,
        requiredClaims: ['exp'],
      }));
    } catch {
      throw ApiError.unauthorized();
    }
    if (payload.token_use !== 'service') throw ApiError.unauthorized();
    const scopes = typeof payload.scope === 'string' ? payload.scope.split(' ') : [];
    if (!scopes.includes(SCOPE)) throw ApiError.forbidden();

    const tenant = req.header(TENANT_HEADER);
    if (!tenant || !UUID.test(tenant)) throw ApiError.badRequest(['X-Virtue-Tenant-Id']);
    req.tenantId = tenant.toLowerCase();
    setContextTenant(req.tenantId);
    return true;
  }
}
