import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CreateLocationUseCase } from '../../application/use_cases/commands/create_location_use_case';
import { DeleteLocationUseCase } from '../../application/use_cases/commands/delete_location_use_case';
import { UpdateLocationUseCase } from '../../application/use_cases/commands/update_location_use_case';
import { GetLocationUseCase } from '../../application/use_cases/queries/get_location_use_case';
import { ListLocationsUseCase } from '../../application/use_cases/queries/list_locations_use_case';
import { AddressFailure } from '../../domain';
import {
  createSeededSavedAddressRepository,
  MOCK_ADDRESS_IDS,
  MOCK_ADDRESS_USER_IDS,
} from '../../infrastructure/repositories/in_memory_saved_address_repository';

function seededUseCases() {
  const repository = createSeededSavedAddressRepository();
  return {
    create: new CreateLocationUseCase(repository),
    list: new ListLocationsUseCase(repository),
    get: new GetLocationUseCase(repository),
    update: new UpdateLocationUseCase(repository),
    delete: new DeleteLocationUseCase(repository),
  };
}

test('list returns only active addresses for offline customer', async () => {
  const { list } = seededUseCases();
  const result = await list.execute({
    userId: MOCK_ADDRESS_USER_IDS.offline,
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(result.items.length, 2);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [MOCK_ADDRESS_IDS.home, MOCK_ADDRESS_IDS.work],
  );
});

test('create requires label line1 and city', async () => {
  const { create } = seededUseCases();
  await assert.rejects(
    () =>
      create.execute({
        userId: MOCK_ADDRESS_USER_IDS.offline,
        label: ' ',
        line1: 'Street',
        city: 'Riyadh',
        countryCode: 'SA',
        marketId: 'sa',
      }),
    (error: unknown) => error instanceof AddressFailure && error.code === 'validation_failed',
  );
});

test('get returns not_found for other customer address', async () => {
  const { get } = seededUseCases();
  await assert.rejects(
    () =>
      get.execute({
        id: MOCK_ADDRESS_IDS.otherCustomer,
        userId: MOCK_ADDRESS_USER_IDS.offline,
      }),
    (error: unknown) => error instanceof AddressFailure && error.code === 'not_found',
  );
});

test('delete soft-deletes address and hides it from list', async () => {
  const { delete: remove, list, get } = seededUseCases();
  await remove.execute({
    id: MOCK_ADDRESS_IDS.work,
    userId: MOCK_ADDRESS_USER_IDS.offline,
  });
  await assert.rejects(
    () =>
      get.execute({
        id: MOCK_ADDRESS_IDS.work,
        userId: MOCK_ADDRESS_USER_IDS.offline,
      }),
    (error: unknown) => error instanceof AddressFailure && error.code === 'not_found',
  );
  const listed = await list.execute({
    userId: MOCK_ADDRESS_USER_IDS.offline,
    marketId: 'sa',
    countryCode: 'SA',
  });
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0]?.id, MOCK_ADDRESS_IDS.home);
});

test('update changes label', async () => {
  const { update, get } = seededUseCases();
  await update.execute({
    id: MOCK_ADDRESS_IDS.home,
    payload: {
      userId: MOCK_ADDRESS_USER_IDS.offline,
      label: 'بيت محدث',
    },
  });
  const loaded = await get.execute({
    id: MOCK_ADDRESS_IDS.home,
    userId: MOCK_ADDRESS_USER_IDS.offline,
  });
  assert.equal(loaded.label, 'بيت محدث');
});
