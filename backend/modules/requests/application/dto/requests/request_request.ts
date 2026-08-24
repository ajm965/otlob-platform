import type { CoordinatesDto, MarketScopeDto } from '@otlob/core';

/** Create input. Persistable fields map onto ServiceRequest; customerId is set by the adapter. */
export interface CreateRequestRequest extends MarketScopeDto {
  readonly id?: string;
  readonly customerId: string;
  readonly serviceId: string;
  readonly description: string;
  readonly preferredTimeStart?: string | null;
  readonly preferredTimeEnd?: string | null;
  /** Direct coordinates; mutually exclusive with addressId. */
  readonly location?: CoordinatesDto | null;
  /**
   * Saved address id resolved to GeoPoint at create time.
   * Not stored on ServiceRequest — only the resolved location is persisted.
   */
  readonly addressId?: string | null;
  /** Documented API example field; not on ServiceRequest — rejected if supplied. */
  readonly title?: unknown;
  /** Documented API example field; not on ServiceRequest — rejected if supplied. */
  readonly budgetMinHalalas?: unknown;
  /** Documented API example field; not on ServiceRequest — rejected if supplied. */
  readonly budgetMaxHalalas?: unknown;
  /** Documented API example field; not on ServiceRequest — rejected if supplied. */
  readonly mediaUrls?: unknown;
}
