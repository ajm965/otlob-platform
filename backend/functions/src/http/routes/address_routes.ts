import type { NextFunction, Request, Response, IRouter } from 'express';
import type { ICreateLocationUseCase, IDeleteLocationUseCase, IGetLocationUseCase, IListLocationsUseCase, IUpdateLocationUseCase } from '@otlob/backend';
import { requireAuthenticatedPrincipal } from '../auth/require_auth';
import { successEnvelope } from '../envelopes';
import { asPlatformRequest } from '../platform_request';

const KSA_MARKET_ID = 'sa';
const KSA_COUNTRY_CODE = 'SA';

export interface AddressRouteDependencies {
  readonly listAddresses: IListLocationsUseCase;
  readonly getAddress: IGetLocationUseCase;
  readonly createAddress: ICreateLocationUseCase;
  readonly updateAddress: IUpdateLocationUseCase;
  readonly deleteAddress: IDeleteLocationUseCase;
}

export function registerAddressRoutes(app: IRouter, deps: AddressRouteDependencies): void {
  const listAddresses = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const result = await deps.listAddresses.execute({
      userId: principal.uid,
      cursor: queryString(req.query.pageToken),
      pageSize: queryNumber(req.query.pageSize),
      marketId: KSA_MARKET_ID,
      countryCode: KSA_COUNTRY_CODE,
    });
    sendList(res, result.items, result.nextCursor);
  });

  const createAddress = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const body = asRecord(req.body);
    const created = await deps.createAddress.execute({
      userId: principal.uid,
      label: asString(body.label),
      line1: asString(body.line1),
      line2: asOptionalString(body.line2),
      city: asString(body.city),
      region: asOptionalString(body.region),
      postalCode: asOptionalString(body.postalCode),
      countryCode: asString(body.countryCode) || KSA_COUNTRY_CODE,
      location: asOptionalLocation(body.location),
      isDefault: asOptionalBoolean(body.isDefault),
      marketId: KSA_MARKET_ID,
    });
    res.status(201).json(successEnvelope(created));
  });

  const getAddress = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const address = await deps.getAddress.execute({
      id: String(req.params.addressId ?? ''),
      userId: principal.uid,
    });
    res.status(200).json(successEnvelope(address));
  });

  const updateAddress = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const body = asRecord(req.body);
    const updated = await deps.updateAddress.execute({
      id: String(req.params.addressId ?? ''),
      payload: {
        userId: principal.uid,
        label: asOptionalString(body.label),
        line1: asOptionalString(body.line1),
        line2: body.line2 === undefined ? undefined : asOptionalString(body.line2),
        city: asOptionalString(body.city),
        region: body.region === undefined ? undefined : asOptionalString(body.region),
        postalCode: body.postalCode === undefined ? undefined : asOptionalString(body.postalCode),
        countryCode: asOptionalString(body.countryCode),
        location: body.location === undefined ? undefined : asOptionalLocation(body.location),
        isDefault: asOptionalBoolean(body.isDefault),
      },
    });
    res.status(200).json(successEnvelope(updated));
  });

  const deleteAddress = handle(async (req, res) => {
    const principal = requireAuthenticatedPrincipal(req);
    const deleted = await deps.deleteAddress.execute({
      id: String(req.params.addressId ?? ''),
      userId: principal.uid,
    });
    res.status(200).json(successEnvelope(deleted));
  });

  app.get('/addresses', listAddresses);
  app.get('/v1/addresses', listAddresses);
  app.post('/addresses', createAddress);
  app.post('/v1/addresses', createAddress);
  app.get('/addresses/:addressId', getAddress);
  app.get('/v1/addresses/:addressId', getAddress);
  app.patch('/addresses/:addressId', updateAddress);
  app.patch('/v1/addresses/:addressId', updateAddress);
  app.delete('/addresses/:addressId', deleteAddress);
  app.delete('/v1/addresses/:addressId', deleteAddress);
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

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function asOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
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
