import type { Request } from 'express';

/** The gym a verified caller named, attached to the request. */
export interface ScopedRequest extends Request {
  tenantId?: string;
}
