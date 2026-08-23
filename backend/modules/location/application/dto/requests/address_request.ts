import type { CoordinatesDto, MarketScopeDto } from '@otlob/core';

export interface CreateAddressRequest extends MarketScopeDto {
  readonly id?: string;
  readonly userId: string;
  readonly label: string;
  readonly line1: string;
  readonly line2?: string | null;
  readonly city: string;
  readonly region?: string | null;
  readonly postalCode?: string | null;
  readonly countryCode: string;
  readonly location?: CoordinatesDto | null;
  readonly isDefault?: boolean;
}

export interface UpdateAddressRequest {
  readonly userId: string;
  readonly label?: string;
  readonly line1?: string;
  readonly line2?: string | null;
  readonly city?: string;
  readonly region?: string | null;
  readonly postalCode?: string | null;
  readonly countryCode?: string;
  readonly location?: CoordinatesDto | null;
  readonly isDefault?: boolean;
}
