import type { CoordinatesDto, EntityIdDto, MarketScopeDto } from '@otlob/core';

export interface AddressResponse extends EntityIdDto, MarketScopeDto {
  readonly userId: string;
  readonly label: string;
  readonly line1: string;
  readonly line2: string | null;
  readonly city: string;
  readonly region: string | null;
  readonly postalCode: string | null;
  readonly countryCode: string;
  readonly location: CoordinatesDto | null;
  readonly isDefault: boolean;
  readonly status: string;
}
