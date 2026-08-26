import type { Request } from 'express';
import type { Logger } from '../infrastructure/logging/logger';
import type { AuthenticatedPrincipal } from './auth/authenticated_principal';

export interface PlatformRequest extends Request {
  requestId: string;
  logger: Logger;
  principal?: AuthenticatedPrincipal;
}

export function asPlatformRequest(req: Request): PlatformRequest {
  return req as PlatformRequest;
}
