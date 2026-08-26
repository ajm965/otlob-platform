import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreateRequestUseCase } from '../../application/use_cases/commands/create_request_use_case';
import { GetRequestUseCase } from '../../application/use_cases/queries/get_request_use_case';
import { ListRequestsUseCase } from '../../application/use_cases/queries/list_requests_use_case';
import { RequestFailure, RequestId } from '../../domain';
import {
  createSeededRequestRepository,
  MOCK_CUSTOMER_IDS,
} from '../../infrastructure/repositories/in_memory_request_repository';
import {
  createSeededSavedAddressRepository,
  InMemorySavedAddressRepository,
  MOCK_ADDRESS_IDS,
  MOCK_ADDRESS_USER_IDS,
} from '../../../location/infrastructure/repositories/in_memory_saved_address_repository';
import {
  AddressId,
  AddressStatus,
  SavedAddress,
} from '../../../location/domain';
import { Address } from '@otlob/core';

function seededUseCases() {
  const repository = createSeededRequestRepository();
  const addressRepository = createSeededSavedAddressRepository();
  return {
    create: new CreateRequestUseCase(repository, addressRepository),
    get: new GetRequestUseCase(repository),
    list: new ListRequestsUseCase(repository),
  };
}

test('create requires serviceId and description', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: '  ',
        description: 'A leak',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ field: string; code: string }>)[0]?.field === 'serviceId',
  );
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: '',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('create requires both preferred times when one is provided', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'A leak',
        preferredTimeStart: '2026-08-20T08:00:00.000Z',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('create rejects an inverted preferred window', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'A leak',
        preferredTimeStart: '2026-08-20T12:00:00.000Z',
        preferredTimeEnd: '2026-08-20T08:00:00.000Z',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('create rejects invalid ISO-8601 preferred times', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'A leak',
        preferredTimeStart: 'not-a-date',
        preferredTimeEnd: '2026-08-20T12:00:00.000Z',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('list rejects an undocumented request status enum', async () => {
  const { list } = seededUseCases();
  await assert.rejects(
    () =>
      list.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        status: 'pending',
        marketId: 'sa',
        countryCode: 'SA',
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ code: string }>)[0]?.code === 'invalid_enum',
  );
});

test('get requires requestId', async () => {
  const { get } = seededUseCases();
  await assert.rejects(
    () => get.execute({ id: '   ', customerId: MOCK_CUSTOMER_IDS.offline }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('create rejects documented-but-unmapped fields without persisting', async () => {
  const repository = createSeededRequestRepository();
  const create = new CreateRequestUseCase(repository, createSeededSavedAddressRepository());
  const unsupported: Array<{ field: string; input: Record<string, unknown> }> = [
    { field: 'title', input: { title: 'A title' } },
    { field: 'budgetMinHalalas', input: { budgetMinHalalas: 1000 } },
    { field: 'budgetMaxHalalas', input: { budgetMaxHalalas: 5000 } },
    { field: 'mediaUrls', input: { mediaUrls: [] } },
  ];

  for (const testCase of unsupported) {
    await assert.rejects(
      () =>
        create.execute({
          customerId: MOCK_CUSTOMER_IDS.offline,
          serviceId: 'pipe-repair',
          description: 'A leak',
          marketId: 'sa',
          countryCode: 'SA',
          ...testCase.input,
        }),
      (error: unknown) =>
        error instanceof RequestFailure &&
        error.code === 'validation_failed' &&
        Array.isArray(error.details.fields) &&
        (error.details.fields as Array<{ field: string }>)[0]?.field === testCase.field,
    );
  }

  assert.equal(await repository.count(), 3);
  assert.equal(await repository.findById(RequestId.from('req-004')), null);
});

test('create resolves addressId to address location without storing addressId', async () => {
  const { create, get } = seededUseCases();
  const created = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'Leak via saved address',
    marketId: 'sa',
    countryCode: 'SA',
    addressId: MOCK_ADDRESS_IDS.home,
  });

  assert.deepEqual(created.location, { latitude: 24.7136, longitude: 46.6753 });
  assert.equal('addressId' in created, false);

  const loaded = await get.execute({ id: created.id, customerId: MOCK_CUSTOMER_IDS.offline });
  assert.deepEqual(loaded.location, { latitude: 24.7136, longitude: 46.6753 });
  assert.equal('addressId' in loaded, false);
});

test('create rejects unknown addressId', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Missing address',
        marketId: 'sa',
        countryCode: 'SA',
        addressId: 'addr-missing',
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'not_found',
  );
});

test('create rejects addressId belonging to another customer', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Other customer address',
        marketId: 'sa',
        countryCode: 'SA',
        addressId: MOCK_ADDRESS_IDS.otherCustomer,
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'not_found',
  );
});

test('create rejects addressId combined with location', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Conflict',
        marketId: 'sa',
        countryCode: 'SA',
        addressId: MOCK_ADDRESS_IDS.home,
        location: { latitude: 24.7, longitude: 46.7 },
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ field: string }>).some((field) => field.field === 'addressId'),
  );
});

test('create rejects addressId when saved address has no location', async () => {
  const repository = createSeededRequestRepository();
  const addressRepository = new InMemorySavedAddressRepository([
    SavedAddress.create(AddressId.from('addr-no-location'), {
      userId: MOCK_ADDRESS_USER_IDS.offline,
      label: 'No coords',
      postal: Address.create({
        line1: 'Street',
        city: 'Riyadh',
        countryCode: 'SA',
      }),
      location: null,
      isDefault: false,
      status: AddressStatus.Active,
      marketId: 'sa',
      countryCode: 'SA',
    }),
  ]);
  const create = new CreateRequestUseCase(repository, addressRepository);
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Address without coords',
        marketId: 'sa',
        countryCode: 'SA',
        addressId: 'addr-no-location',
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ code: string }>)[0]?.code ===
        'location_required',
  );
});

test('create persists a valid location as GeoPoint coordinates', async () => {
  const { create, get } = seededUseCases();
  const created = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'Leak with location',
    marketId: 'sa',
    countryCode: 'SA',
    location: { latitude: 24.7, longitude: 46.7 },
  });

  assert.deepEqual(created.location, { latitude: 24.7, longitude: 46.7 });

  const loaded = await get.execute({ id: created.id, customerId: MOCK_CUSTOMER_IDS.offline });
  assert.deepEqual(loaded.location, { latitude: 24.7, longitude: 46.7 });
});

test('create without location stores null', async () => {
  const { create } = seededUseCases();
  const created = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'No location',
    marketId: 'sa',
    countryCode: 'SA',
  });

  assert.equal(created.location, null);
});

test('create rejects latitude out of range', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Bad latitude',
        marketId: 'sa',
        countryCode: 'SA',
        location: { latitude: 91, longitude: 46.7 },
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ field: string }>)[0]?.field === 'location.latitude',
  );
});

test('create rejects longitude out of range', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        customerId: MOCK_CUSTOMER_IDS.offline,
        serviceId: 'pipe-repair',
        description: 'Bad longitude',
        marketId: 'sa',
        countryCode: 'SA',
        location: { latitude: 24.7, longitude: 181 },
      }),
    (error: unknown) =>
      error instanceof RequestFailure &&
      error.code === 'validation_failed' &&
      Array.isArray(error.details.fields) &&
      (error.details.fields as Array<{ field: string }>)[0]?.field === 'location.longitude',
  );
});
