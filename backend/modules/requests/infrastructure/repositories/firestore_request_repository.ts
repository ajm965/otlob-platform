import { DateRange, GeoPoint, type CursorPagination, type Page, type SortOptions } from '@otlob/core';
import { FieldValue, GeoPoint as FirestoreGeoPoint, type Firestore, type Query } from 'firebase-admin/firestore';
import {
  RequestId,
  RequestStatus,
  ServiceRequest,
  type IRequestRepository,
  type ServiceRequestFilter,
} from '../../domain';

const REQUESTS_COLLECTION = 'requests';

export class FirestoreRequestRepository implements IRequestRepository {
  public constructor(private readonly firestore: Firestore) {}

  public async create(entity: ServiceRequest): Promise<ServiceRequest> {
    const ref = this.isGeneratedSequentialId(entity.id.value)
      ? this.collection().doc()
      : this.collection().doc(entity.id.value);
    const persisted = ServiceRequest.create(RequestId.from(ref.id), {
      customerId: entity.customerId,
      serviceId: entity.serviceId,
      status: entity.status,
      description: entity.description,
      location: entity.location,
      preferredWindow: entity.preferredWindow,
      acceptedOfferId: entity.acceptedOfferId,
      bookingId: entity.bookingId,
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

  public async update(entity: ServiceRequest): Promise<ServiceRequest> {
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

  public async delete(id: RequestId): Promise<void> {
    await this.collection().doc(id.value).delete();
  }

  public async findById(id: RequestId): Promise<ServiceRequest | null> {
    const snapshot = await this.collection().doc(id.value).get();
    if (!snapshot.exists) {
      return null;
    }
    return fromFirestoreDocument(snapshot.id, snapshot.data());
  }

  public async exists(id: RequestId): Promise<boolean> {
    const snapshot = await this.collection().doc(id.value).get();
    return snapshot.exists;
  }

  public async findAll(
    filter?: ServiceRequestFilter,
    sort?: SortOptions,
  ): Promise<readonly ServiceRequest[]> {
    void sort;
    const snapshot = await this.buildQuery(filter).get();
    return snapshot.docs
      .map((doc) => fromFirestoreDocument(doc.id, doc.data()))
      .filter((request): request is ServiceRequest => request !== null)
      .sort((left, right) => left.id.value.localeCompare(right.id.value));
  }

  public async search(
    query: string,
    filter?: ServiceRequestFilter,
    sort?: SortOptions,
  ): Promise<readonly ServiceRequest[]> {
    const needle = query.trim().toLowerCase();
    return (await this.findAll(filter, sort)).filter((request) =>
      request.description.toLowerCase().includes(needle),
    );
  }

  public async count(filter?: ServiceRequestFilter): Promise<number> {
    const snapshot = await this.buildQuery(filter).get();
    return snapshot.size;
  }

  public async paginate(
    pagination: CursorPagination,
    filter?: ServiceRequestFilter,
    sort?: SortOptions,
  ): Promise<Page<ServiceRequest>> {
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
    return this.firestore.collection(REQUESTS_COLLECTION);
  }

  private buildQuery(filter?: ServiceRequestFilter): Query {
    let query: Query = this.collection();
    if (filter?.customerId) {
      query = query.where('customerId', '==', filter.customerId);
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
    return /^req-\d+$/.test(value);
  }
}

function toFirestoreDocument(request: ServiceRequest): Record<string, unknown> {
  return {
    customerId: request.customerId,
    serviceId: request.serviceId,
    status: request.status,
    description: request.description,
    location:
      request.location === null
        ? null
        : new FirestoreGeoPoint(
            request.location.coordinates.latitude,
            request.location.coordinates.longitude,
          ),
    preferredTimeStart: request.preferredWindow?.start.toISOString() ?? null,
    preferredTimeEnd: request.preferredWindow?.end.toISOString() ?? null,
    acceptedOfferId: request.acceptedOfferId,
    bookingId: request.bookingId,
    marketId: request.marketId,
    countryCode: request.countryCode,
  };
}

function fromFirestoreDocument(
  id: string,
  data: FirebaseFirestore.DocumentData | undefined,
): ServiceRequest | null {
  if (data === undefined) {
    return null;
  }
  const customerId = asString(data.customerId);
  const serviceId = asString(data.serviceId);
  const description = asString(data.description);
  const marketId = asString(data.marketId);
  const countryCode = asString(data.countryCode);
  const status = asRequestStatus(data.status);
  if (
    customerId.length === 0 ||
    serviceId.length === 0 ||
    description.length === 0 ||
    marketId.length === 0 ||
    countryCode.length === 0 ||
    status === null
  ) {
    return null;
  }
  return ServiceRequest.create(RequestId.from(id), {
    customerId,
    serviceId,
    status,
    description,
    location: toDomainGeoPoint(data.location),
    preferredWindow: toPreferredWindow(data.preferredTimeStart, data.preferredTimeEnd),
    acceptedOfferId: nullableString(data.acceptedOfferId),
    bookingId: nullableString(data.bookingId),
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

function toPreferredWindow(start: unknown, end: unknown): DateRange | null {
  const startText = nullableString(start);
  const endText = nullableString(end);
  if (startText === null || endText === null) {
    return null;
  }
  const startDate = new Date(startText);
  const endDate = new Date(endText);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return null;
  }
  try {
    return DateRange.create(startDate, endDate);
  } catch {
    return null;
  }
}

function asRequestStatus(value: unknown): RequestStatus | null {
  const allowed = Object.values(RequestStatus) as string[];
  if (typeof value === 'string' && allowed.includes(value)) {
    return value as RequestStatus;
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
