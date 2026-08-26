import type { NextFunction, Request, Response, IRouter } from 'express';
import type {
  ICreateRequestUseCase,
  IGetRequestUseCase,
  IListRequestsUseCase,
  IPublishRequestUseCase,
} from '@otlob/backend';
import { requireAuthenticatedPrincipal } from '../auth/require_auth';
import { successEnvelope } from '../envelopes';
import { asPlatformRequest } from '../platform_request';

const KSA_MARKET_ID = 'sa';
const KSA_COUNTRY_CODE = 'SA';

export interface RequestRouteDependencies {
  readonly createRequest: ICreateRequestUseCase;
  readonly getRequest: IGetRequestUseCase;
  readonly listRequests: IListRequestsUseCase;
  readonly publishRequest: IPublishRequestUseCase;
}

export function registerRequestRoutes(app: IRouter, deps: RequestRouteDependencies): void {
  const createRequest = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const body = asRecord(req.body);
    const created = await deps.createRequest.execute({
      customerId: principal.uid,
      serviceId: asString(body.serviceId),
      description: asString(body.description),
      preferredTimeStart: asOptionalIso(body.preferredTimeStart),
      preferredTimeEnd: asOptionalIso(body.preferredTimeEnd),
      location: asOptionalLocation(body.location),
      addressId: asOptionalAddressId(body.addressId),
      title: optionalBodyField(body, 'title'),
      budgetMinHalalas: optionalBodyField(body, 'budgetMinHalalas'),
      budgetMaxHalalas: optionalBodyField(body, 'budgetMaxHalalas'),
      mediaUrls: optionalBodyField(body, 'mediaUrls'),
      marketId: KSA_MARKET_ID,
      countryCode: KSA_COUNTRY_CODE,
    });
    res.status(201).json(successEnvelope(created));
  });

  const listRequests = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const result = await deps.listRequests.execute({
      customerId: principal.uid,
      status: queryString(req.query.status),
      cursor: queryString(req.query.pageToken),
      pageSize: queryNumber(req.query.pageSize),
      marketId: KSA_MARKET_ID,
      countryCode: KSA_COUNTRY_CODE,
    });
    sendList(res, result.items, result.nextCursor);
  });

  const getRequest = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const request = await deps.getRequest.execute({
      id: String(req.params.requestId ?? ''),
      customerId: principal.uid,
    });
    res.status(200).json(successEnvelope(request));
  });

  const publishRequest = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const published = await deps.publishRequest.execute({
      requestId: String(req.params.requestId ?? ''),
      customerId: principal.uid,
    });
    res.status(200).json(successEnvelope(published));
  });

  app.post('/requests', createRequest);
  app.post('/v1/requests', createRequest);
  app.get('/requests', listRequests);
  app.get('/v1/requests', listRequests);
  app.get('/requests/:requestId', getRequest);
  app.get('/v1/requests/:requestId', getRequest);
  app.post('/requests/:requestId/publish', publishRequest);
  app.post('/v1/requests/:requestId/publish', publishRequest);
}

function sendList<T>(res: Response, items: readonly T[], nextCursor: string | null): void {
  res.status(200).json(
    successEnvelope({
      items,
      nextPageToken: nextCursor,
    }),
  );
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

function optionalBodyField(body: Record<string, unknown>, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(body, key) ? body[key] : undefined;
}

function asOptionalIso(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  return typeof value === 'string' ? value : undefined;
}

function asOptionalLocation(
  value: unknown,
): { latitude: number; longitude: number } | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  return {
    latitude: typeof record.latitude === 'number' ? record.latitude : Number.NaN,
    longitude: typeof record.longitude === 'number' ? record.longitude : Number.NaN,
  };
}

function asOptionalAddressId(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  return typeof value === 'string' ? value : '';
}

function queryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function queryNumber(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
