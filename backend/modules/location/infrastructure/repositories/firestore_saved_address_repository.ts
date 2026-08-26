import { FieldValue, GeoPoint as FirestoreGeoPoint, type Firestore, type Query } from 'firebase-admin/firestore';
import { Address, GeoPoint, type CursorPagination, type Page, type SortOptions } from '@otlob/core';
import {
  AddressId,
  AddressStatus,
  SavedAddress,
  type ILocationRepository,
  type SavedAddressFilter,
} from '../../domain';

const ADDRESSES_COLLECTION = 'addresses';

export class FirestoreSavedAddressRepository implements ILocationRepository {
  public constructor(private readonly firestore: Firestore) {}

  public async create(entity: SavedAddress): Promise<SavedAddress> {
    const ref = this.isGeneratedSequentialId(entity.id.value)
      ? this.collection().doc()
      : this.collection().doc(entity.id.value);
    const persisted = SavedAddress.create(AddressId.from(ref.id), {
      userId: entity.userId,
      label: entity.label,
      postal: entity.postal,
      location: entity.location,
      isDefault: entity.isDefault,
      status: entity.status,
      marketId: entity.marketId,
      countryCode: entity.countryCode,
    });
    const now = FieldValue.serverTimestamp();
    await ref.set({
      ...toFirestoreDocument(persisted),
      createdAt: now,
      updatedAt: now,
    });
    return persisted;
  }

  public async update(entity: SavedAddress): Promise<SavedAddress> {
    const ref = this.collection().doc(entity.id.value);
    await ref.set(
      {
        ...toFirestoreDocument(entity),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return entity;
  }

  public async delete(id: AddressId): Promise<void> {
    await this.collection().doc(id.value).delete();
  }

  public async findById(id: AddressId): Promise<SavedAddress | null> {
    const snapshot = await this.collection().doc(id.value).get();
    if (!snapshot.exists) {
      return null;
    }
    return fromFirestoreDocument(snapshot.id, snapshot.data());
  }

  public async exists(id: AddressId): Promise<boolean> {
    const snapshot = await this.collection().doc(id.value).get();
    return snapshot.exists;
  }

  public async findAll(
    filter?: SavedAddressFilter,
    sort?: SortOptions,
  ): Promise<readonly SavedAddress[]> {
    void sort;
    const snapshot = await this.buildQuery(filter).get();
    return snapshot.docs
      .map((doc) => fromFirestoreDocument(doc.id, doc.data()))
      .filter((address): address is SavedAddress => address !== null)
      .sort((left, right) => left.id.value.localeCompare(right.id.value));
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
    const snapshot = await this.buildQuery(filter).get();
    return snapshot.size;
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

  private collection() {
    return this.firestore.collection(ADDRESSES_COLLECTION);
  }

  private buildQuery(filter?: SavedAddressFilter): Query {
    let query: Query = this.collection();
    if (filter?.userId) {
      query = query.where('userId', '==', filter.userId);
    }
    if (filter?.marketId) {
      query = query.where('marketId', '==', filter.marketId);
    }
    if (filter?.countryCode) {
      query = query.where('countryCode', '==', filter.countryCode);
    }
    if (filter?.statuses && filter.statuses.length === 1) {
      query = query.where('status', '==', filter.statuses[0]);
    }
    return query;
  }

  private isGeneratedSequentialId(value: string): boolean {
    return /^addr-\d+$/.test(value);
  }
}

function toFirestoreDocument(address: SavedAddress): Record<string, unknown> {
  return {
    userId: address.userId,
    label: address.label,
    line1: address.postal.line1,
    line2: address.postal.line2,
    city: address.postal.city,
    region: address.postal.region,
    postalCode: address.postal.postalCode,
    countryCode: address.countryCode,
    marketId: address.marketId,
    location:
      address.location === null
        ? null
        : new FirestoreGeoPoint(
            address.location.coordinates.latitude,
            address.location.coordinates.longitude,
          ),
    isDefault: address.isDefault,
    status: address.status,
  };
}

function fromFirestoreDocument(id: string, data: FirebaseFirestore.DocumentData | undefined): SavedAddress | null {
  if (data === undefined) {
    return null;
  }
  const userId = asString(data.userId);
  const label = asString(data.label);
  const line1 = asString(data.line1);
  const city = asString(data.city);
  const countryCode = asString(data.countryCode);
  const marketId = asString(data.marketId);
  const status = asAddressStatus(data.status);
  if (
    userId.length === 0 ||
    label.length === 0 ||
    line1.length === 0 ||
    city.length === 0 ||
    countryCode.length === 0 ||
    marketId.length === 0 ||
    status === null
  ) {
    return null;
  }
  return SavedAddress.create(AddressId.from(id), {
    userId,
    label,
    postal: Address.create({
      line1,
      line2: nullableString(data.line2),
      city,
      region: nullableString(data.region),
      postalCode: nullableString(data.postalCode),
      countryCode,
    }),
    location: toDomainGeoPoint(data.location),
    isDefault: data.isDefault === true,
    status,
    marketId,
    countryCode,
  });
}

function toDomainGeoPoint(value: unknown): GeoPoint | null {
  if (value instanceof FirestoreGeoPoint) {
    return GeoPoint.create(value.latitude, value.longitude);
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.latitude === 'number' && typeof record.longitude === 'number') {
      return GeoPoint.create(record.latitude, record.longitude);
    }
  }
  return null;
}

function asAddressStatus(value: unknown): AddressStatus | null {
  if (value === AddressStatus.Active || value === 'active') {
    return AddressStatus.Active;
  }
  if (value === AddressStatus.Archived || value === 'archived') {
    return AddressStatus.Archived;
  }
  return null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : null;
}

function startIndex<T>(items: readonly T[], cursor: string | null, idOf: (item: T) => string): number {
  if (cursor === null || cursor.length === 0) {
    return 0;
  }
  const index = items.findIndex((item) => idOf(item) === cursor);
  return index === -1 ? items.length : index + 1;
}
