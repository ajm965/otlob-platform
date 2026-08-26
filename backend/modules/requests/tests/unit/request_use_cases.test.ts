import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreateRequestUseCase } from '../../application/use_cases/commands/create_request_use_case';
import { PublishRequestUseCase } from '../../application/use_cases/commands/publish_request_use_case';
import { GetRequestUseCase } from '../../application/use_cases/queries/get_request_use_case';
import { ListRequestsUseCase } from '../../application/use_cases/queries/list_requests_use_case';
import { RequestFailure } from '../../domain';
import {
  createSeededRequestRepository,
  MOCK_CUSTOMER_IDS,
  MOCK_REQUEST_IDS,
} from '../../infrastructure/repositories/in_memory_request_repository';
import { createSeededSavedAddressRepository } from '../../../location/infrastructure/repositories/in_memory_saved_address_repository';

function seededUseCases() {
  const repository = createSeededRequestRepository();
  return {
    create: new CreateRequestUseCase(repository, createSeededSavedAddressRepository()),
    publish: new PublishRequestUseCase(repository),
    get: new GetRequestUseCase(repository),
    list: new ListRequestsUseCase(repository),
  };
}

test('create request assigns a deterministic id and lands in draft', async () => {
  const { create, get } = seededUseCases();
  const created = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'New leak under sink',
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(created.id, 'req-004');
  assert.equal(created.status, 'draft');
  assert.equal(created.customerId, MOCK_CUSTOMER_IDS.offline);
  assert.equal(created.location, null);

  const loaded = await get.execute({ id: 'req-004', customerId: MOCK_CUSTOMER_IDS.offline });
  assert.equal(loaded.description, 'New leak under sink');
});

test('create request ids increment deterministically', async () => {
  const { create } = seededUseCases();
  const first = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'First',
    marketId: 'sa',
    countryCode: 'SA',
  });
  const second = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'Second',
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(first.id, 'req-004');
  assert.equal(second.id, 'req-005');
});

test('list customer requests excludes other customers and can filter status', async () => {
  const { list } = seededUseCases();
  const mine = await list.execute({ customerId: MOCK_CUSTOMER_IDS.offline, marketId: 'sa', countryCode: 'SA' });
  assert.equal(mine.items.length, 2);
  assert.deepEqual(
    mine.items.map((item) => item.id),
    [MOCK_REQUEST_IDS.draftMine, MOCK_REQUEST_IDS.openMine],
  );
  assert.equal(mine.nextCursor, null);

  const drafts = await list.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    status: 'draft',
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(drafts.items.length, 1);
  assert.equal(drafts.items[0]?.id, MOCK_REQUEST_IDS.draftMine);
});

test('get request returns a deterministic item and not_found for unknown ids', async () => {
  const { get } = seededUseCases();
  const found = await get.execute({ id: MOCK_REQUEST_IDS.openMine, customerId: MOCK_CUSTOMER_IDS.offline });
  assert.equal(found.serviceId, 'ac-gas-refill');
  await assert.rejects(
    () => get.execute({ id: 'missing-request', customerId: MOCK_CUSTOMER_IDS.offline }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'not_found',
  );
});

test('publish request transitions draft to open when location is present', async () => {
  const { create, publish, get } = seededUseCases();
  const created = await create.execute({
    customerId: MOCK_CUSTOMER_IDS.offline,
    serviceId: 'pipe-repair',
    description: 'Ready to publish',
    location: { latitude: 24.7, longitude: 46.7 },
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(created.status, 'draft');

  const published = await publish.execute({
    requestId: created.id,
    customerId: MOCK_CUSTOMER_IDS.offline,
  });
  assert.equal(published.status, 'open');
  assert.deepEqual(published.location, { latitude: 24.7, longitude: 46.7 });

  const loaded = await get.execute({ id: created.id, customerId: MOCK_CUSTOMER_IDS.offline });
  assert.equal(loaded.status, 'open');
});

test('publish request is idempotent when already open', async () => {
  const { publish } = seededUseCases();
  const first = await publish.execute({
    requestId: MOCK_REQUEST_IDS.openMine,
    customerId: MOCK_CUSTOMER_IDS.offline,
  });
  const second = await publish.execute({
    requestId: MOCK_REQUEST_IDS.openMine,
    customerId: MOCK_CUSTOMER_IDS.offline,
  });
  assert.equal(first.status, 'open');
  assert.deepEqual(second, first);
});

test('publish request rejects draft without location', async () => {
  const { publish } = seededUseCases();
  await assert.rejects(
    () =>
      publish.execute({
        requestId: MOCK_REQUEST_IDS.draftMine,
        customerId: MOCK_CUSTOMER_IDS.offline,
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'validation_failed',
  );
});

test('publish request returns not_found for other customers and unknown ids', async () => {
  const { publish } = seededUseCases();
  await assert.rejects(
    () =>
      publish.execute({
        requestId: MOCK_REQUEST_IDS.openOther,
        customerId: MOCK_CUSTOMER_IDS.offline,
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'not_found',
  );
  await assert.rejects(
    () =>
      publish.execute({
        requestId: 'missing-request',
        customerId: MOCK_CUSTOMER_IDS.offline,
      }),
    (error: unknown) => error instanceof RequestFailure && error.code === 'not_found',
  );
});
