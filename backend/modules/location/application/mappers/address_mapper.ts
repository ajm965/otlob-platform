import type { CoordinatesDto } from '@otlob/core';
import type { SavedAddress } from '../../domain';
import type { AddressResponse } from '../dto';

export function toAddressResponse(address: SavedAddress): AddressResponse {
  return {
    id: address.id.value,
    marketId: address.marketId,
    countryCode: address.countryCode,
    userId: address.userId,
    label: address.label,
    line1: address.postal.line1,
    line2: address.postal.line2,
    city: address.postal.city,
    region: address.postal.region,
    postalCode: address.postal.postalCode,
    location: toCoordinates(address),
    isDefault: address.isDefault,
    status: address.status,
  };
}

function toCoordinates(address: SavedAddress): CoordinatesDto | null {
  if (address.location === null) {
    return null;
  }
  return {
    latitude: address.location.coordinates.latitude,
    longitude: address.location.coordinates.longitude,
  };
}
