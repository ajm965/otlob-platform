import { Address, GeoPoint, type CursorPagination, type Page, type SortOptions } from '@otlob/core';
import {
  AddressId,
  AddressStatus,
  SavedAddress,
  type ILocationRepository,
  type SavedAddressFilter,
} from '../../domain';

export const MOCK_ADDRESS_IDS = {
  home: 'addr-001',
  work: 'addr-002',
  otherCustomer: 'addr-003',
} as const;

export const MOCK_ADDRESS_USER_IDS = {
  offline: 'offline-customer',
  other: 'other-customer',
} as const;

export function createMockAddresses(): readonly SavedAddress[] {
  return [
    SavedAddress.create(AddressId.from(MOCK_ADDRESS_IDS.home), {
      userId: MOCK_ADDRESS_USER_IDS.offline,
      label: 'المنزل',
      postal: Address.create({
        line1: 'حي النرجس، شارع الأمير سلطان',
        city: 'الرياض',
        region: 'منطقة الرياض',
        postalCode: '12345',
        countryCode: 'SA',
      }),
      location: GeoPoint.create(24.7136, 46.6753),
      isDefault: true,
      status: AddressStatus.Active,
      marketId: 'sa',
      countryCode: 'SA',
    }),
    SavedAddress.create(AddressId.from(MOCK_ADDRESS_IDS.work), {
      userId: MOCK_ADDRESS_USER_IDS.offline,
      label: 'العمل',
      postal: Address.create({
        line1: 'طريق الملك فهد، برج الأعمال',
        city: 'الرياض',
        region: 'منطقة الرياض',
        postalCode: '11564',
        countryCode: 'SA',
      }),
      location: GeoPoint.create(24.7500, 46.6500),
      isDefault: false,
      status: AddressStatus.Active,
      marketId: 'sa',
      countryCode: 'SA',
    }),
    SavedAddress.create(AddressId.from(MOCK_ADDRESS_IDS.otherCustomer), {
      userId: MOCK_ADDRESS_USER_IDS.other,
      label: 'Other customer home',
      postal: Address.create({
        line1: 'Other street',
        city: 'Jeddah',
        countryCode: 'SA',
      }),
      location: GeoPoint.create(21.4858, 39.1925),
      isDefault: true,
      status: AddressStatus.Active,
      marketId: 'sa',
      countryCode: 'SA',
    }),
  ];
}

export class InMemorySavedAddressRepository implements ILocationRepository {
  private readonly items = new Map<string, SavedAddress>();

  public constructor(seed: readonly SavedAddress[] = []) {
    for (const address of seed) {
      this.items.set(address.id.value, address);
    }
  }

  public async create(entity: SavedAddress): Promise<SavedAddress> {
    this.items.set(entity.id.value, entity);
    return entity;
  }

  public async update(entity: SavedAddress): Promise<SavedAddress> {
    this.items.set(entity.id.value, entity);
    return entity;
  }

  public async delete(id: AddressId): Promise<void> {
    this.items.delete(id.value);
  }

  public async findById(id: AddressId): Promise<SavedAddress | null> {
    return this.items.get(id.value) ?? null;
  }

  public async exists(id: AddressId): Promise<boolean> {
    return this.items.has(id.value);
  }

  public async findAll(
    filter?: SavedAddressFilter,
    sort?: SortOptions,
  ): Promise<readonly SavedAddress[]> {
    void sort;
    return [...this.items.values()].filter((address) => matchesAddress(address, filter));
  }

  public async search(
    query: string,
    filter?: SavedAddressFilter,
    sort?: SortOptions,
  ): Promise<readonly SavedAddress[]> {
    const needle = query.trim().toLowerCase();
    return (await this.findAll(filter, sort)).filter((address) =>
      address.label.toLowerCase().includes(needle),
    );
  }

  public async count(filter?: SavedAddressFilter): Promise<number> {
    return (await this.findAll(filter)).length;
  }

  public async paginate(
    pagination: CursorPagination,
    filter?: SavedAddressFilter,
    sort?: SortOptions,
  ): Promise<Page<SavedAddress>> {
    const all = await this.findAll(filter, sort);
    const start = startIndex(all, pagination.cursor, (item) => item.id.value);
    const items = all.slice(start, start + pagination.pageSize);
    const end = start + items.length;
    const hasMore = end < all.length;
    return {
      items,
      pageInfo: {
        nextCursor: hasMore ? items[items.length - 1]?.id.value ?? null : null,
        hasMore,
      },
    };
  }
}

export function createSeededSavedAddressRepository(): InMemorySavedAddressRepository {
  return new InMemorySavedAddressRepository(createMockAddresses());
}

function matchesAddress(address: SavedAddress, filter?: SavedAddressFilter): boolean {
  if (filter?.statuses && !filter.statuses.includes(address.status)) {
    return false;
  }
  if (filter?.userId && address.userId !== filter.userId) {
    return false;
  }
  if (filter?.marketId && address.marketId !== filter.marketId) {
    return false;
  }
  if (filter?.countryCode && address.countryCode !== filter.countryCode) {
    return false;
  }
  return true;
}

function startIndex<T>(items: readonly T[], cursor: string | null, idOf: (item: T) => string): number {
  if (cursor === null || cursor.length === 0) {
    return 0;
  }
  const index = items.findIndex((item) => idOf(item) === cursor);
  return index === -1 ? items.length : index + 1;
}
