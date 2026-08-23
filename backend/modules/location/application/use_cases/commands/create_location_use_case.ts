import { Address, GeoPoint } from '@otlob/core';
import type { CoordinatesDto } from '@otlob/core';
import {
  AddressFailure,
  AddressId,
  AddressStatus,
  SavedAddress,
  type ILocationRepository,
} from '../../../domain';
import type { CreateAddressRequest, AddressResponse } from '../../dto';
import { toAddressResponse } from '../../mappers/address_mapper';
import type { ICreateLocationUseCase } from './i_create_location_use_case';

export class CreateLocationUseCase implements ICreateLocationUseCase {
  public constructor(private readonly addressRepository: ILocationRepository) {}

  public async execute(input: CreateAddressRequest): Promise<AddressResponse> {
    const userId = requiredText(input.userId, 'userId');
    const label = requiredText(input.label, 'label');
    const line1 = requiredText(input.line1, 'line1');
    const city = requiredText(input.city, 'city');
    const countryCode = requiredText(input.countryCode, 'countryCode');
    const marketId = requiredText(input.marketId, 'marketId');
    const location = parseLocation(input.location);
    const postal = Address.create({
      line1,
      line2: nullableText(input.line2),
      city,
      region: nullableText(input.region),
      postalCode: nullableText(input.postalCode),
      countryCode,
    });
    const id = await this.nextAddressId(input.id);
    const isDefault = input.isDefault === true;

    if (isDefault) {
      await this.clearDefaultForUser(userId);
    }

    const created = await this.addressRepository.create(
      SavedAddress.create(id, {
        userId,
        label,
        postal,
        location,
        isDefault,
        status: AddressStatus.Active,
        marketId,
        countryCode,
      }),
    );
    return toAddressResponse(created);
  }

  private async nextAddressId(explicitId: string | undefined): Promise<AddressId> {
    if (explicitId !== undefined && explicitId.trim().length > 0) {
      return AddressId.from(explicitId.trim());
    }
    const next = (await this.addressRepository.count()) + 1;
    return AddressId.from(`addr-${String(next).padStart(3, '0')}`);
  }

  private async clearDefaultForUser(userId: string): Promise<void> {
    const addresses = await this.addressRepository.findAll({
      userId,
      statuses: [AddressStatus.Active],
    });
    for (const address of addresses) {
      if (!address.isDefault) {
        continue;
      }
      await this.addressRepository.update(
        SavedAddress.create(address.id, {
          userId: address.userId,
          label: address.label,
          postal: address.postal,
          location: address.location,
          isDefault: false,
          status: address.status,
          marketId: address.marketId,
          countryCode: address.countryCode,
        }),
      );
    }
  }
}

function requiredText(value: string | undefined, field: string): string {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    throw new AddressFailure('validation_failed', 'Required field missing', {
      fields: [{ field, code: 'required' }],
    });
  }
  return trimmed;
}

function nullableText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseLocation(location: CoordinatesDto | null | undefined): GeoPoint | null {
  if (location === undefined || location === null) {
    return null;
  }
  const { latitude, longitude } = location;
  if (!Number.isFinite(latitude)) {
    throw new AddressFailure('validation_failed', 'latitude out of range', {
      fields: [{ field: 'location.latitude', code: 'out_of_range' }],
    });
  }
  if (!Number.isFinite(longitude)) {
    throw new AddressFailure('validation_failed', 'longitude out of range', {
      fields: [{ field: 'location.longitude', code: 'out_of_range' }],
    });
  }
  try {
    return GeoPoint.create(latitude, longitude);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid location';
    if (message.includes('latitude')) {
      throw new AddressFailure('validation_failed', message, {
        fields: [{ field: 'location.latitude', code: 'out_of_range' }],
      });
    }
    if (message.includes('longitude')) {
      throw new AddressFailure('validation_failed', message, {
        fields: [{ field: 'location.longitude', code: 'out_of_range' }],
      });
    }
    throw new AddressFailure('validation_failed', message, {
      fields: [{ field: 'location', code: 'invalid' }],
    });
  }
}
