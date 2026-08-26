import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../http_error';
import { asPlatformRequest } from '../platform_request';
import type { IdTokenVerifier } from './id_token_verifier';

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function createAuthMiddleware(verifier: IdTokenVerifier) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = readBearerToken(req);
    if (token === null) {
      next(new HttpError(401, 'unauthenticated', 'Authentication required.'));
      return;
    }
    try {
      const principal = await verifier.verify(token);
      asPlatformRequest(req).principal = principal;
      next();
    } catch {
      next(new HttpError(401, 'unauthenticated', 'Invalid or expired authentication token.'));
    }
  };
}
