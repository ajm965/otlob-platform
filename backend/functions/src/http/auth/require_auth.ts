import type { Request } from 'express';
import { HttpError } from '../http_error';
import type { AuthenticatedPrincipal } from './authenticated_principal';
import { asPlatformRequest } from '../platform_request';

export function requireAuthenticatedPrincipal(req: Request): AuthenticatedPrincipal {
  const principal = asPlatformRequest(req).principal;
  if (principal === undefined) {
    throw new HttpError(401, 'unauthenticated', 'Authentication required.');
  }
  return principal;
}
