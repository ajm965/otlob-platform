import type { NextFunction, Request, Response, IRouter } from 'express';
import type { ICompleteRegistrationUseCase, IGetCurrentUserUseCase } from '@otlob/backend';
import { successEnvelope } from '../envelopes';
import { HttpError } from '../http_error';
import { requireAuthenticatedPrincipal } from '../auth/require_auth';
import { asPlatformRequest } from '../platform_request';

export interface AuthRouteDependencies {
  readonly completeRegistration: ICompleteRegistrationUseCase;
  readonly getCurrentUser: IGetCurrentUserUseCase;
}

export function registerAuthRoutes(app: IRouter, deps: AuthRouteDependencies): void {
  const bootstrap = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const body = asRecord(req.body);
    const profile = await deps.completeRegistration.execute({
      id: principal.uid,
      payload: {
        fullName: asString(body.fullName),
        locale: asLocale(body.locale),
        primaryRole: asPrimaryRole(body.primaryRole),
      },
    });
    res.status(200).json(successEnvelope(profile));
  });

  const getMe = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const profile = await deps.getCurrentUser.execute({ userId: principal.uid });
    res.status(200).json(successEnvelope(profile));
  });

  const notImplemented = handle(async (_req, _res) => {
    throw new HttpError(501, 'not_implemented', 'This authentication endpoint is not implemented.');
  });

  app.post('/auth/bootstrap', bootstrap);
  app.post('/v1/auth/bootstrap', bootstrap);
  app.get('/auth/me', getMe);
  app.get('/v1/auth/me', getMe);
  app.patch('/auth/me', notImplemented);
  app.patch('/v1/auth/me', notImplemented);
  app.post('/auth/devices', notImplemented);
  app.post('/v1/auth/devices', notImplemented);
  app.delete('/auth/devices', notImplemented);
  app.delete('/v1/auth/devices', notImplemented);
}

function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    asPlatformRequest(req);
    void fn(req, res).catch(next);
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asLocale(value: unknown): 'ar' | 'en' {
  return value === 'en' ? 'en' : 'ar';
}

function asPrimaryRole(
  value: unknown,
): 'customer' | 'technician' | 'company_operator' {
  if (value === 'technician' || value === 'company_operator') {
    return value;
  }
  return 'customer';
}
