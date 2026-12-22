import type { Request } from 'express';

export interface ScopedRequest extends Request {
  tenantId?: string;
}
