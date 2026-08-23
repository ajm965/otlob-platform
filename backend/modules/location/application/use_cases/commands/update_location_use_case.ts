import { Address, GeoPoint } from '@otlob/core';
import type { CoordinatesDto } from '@otlob/core';
import {
  AddressFailure,
  AddressId,
  AddressStatus,
  SavedAddress,
  type ILocationRepository,
} from '../../../domain';
import type { AddressResponse } from '../../dto';
import { toAddressResponse } from '../../mappers/address_mapper';
import type { IUpdateLocationUseCase, UpdateLocationUseCaseInput } from './i_update_location_use_case';

export class UpdateLocationUseCase implements IUpdateLocationUseCase {
  public constructor(private readonly addressRepository: ILocationRepository) {}

  public async execute(input: UpdateLocationUseCaseInput): Promise<AddressResponse> {
    const id = input.id.trim();
    if (id.length === 0) {
      throw new AddressFailure('validation_failed', 'Required field missing', {
        fields: [{ field: 'addressId', code: 'required' }],
      });
    }
    const userId = requiredText(input.payload.userId, 'userId');
    const existing = await this.addressRepository.findById(AddressId.from(id));
    if (existing === null || existing.status !== AddressStatus.Active) {
      throw new AddressFailure('not_found', 'The requested path was not found.', {
        addressId: id,
      });
    }
    if (existing.userId !== userId) {
      throw new AddressFailure('not_found', 'The requested path was not found.', {
        addressId: id,
      });
    }

    const nextIsDefault = input.payload.isDefault ?? existing.isDefault;
    if (nextIsDefault && !existing.isDefault) {
      await this.clearDefaultForUser(userId, existing.id.value);
    }

    const postal = Address.create({
      line1: input.payload.line1?.trim() ?? existing.postal.line1,
      line2: input.payload.line2 !== undefined ? nullableText(input.payload.line2) : existing.postal.line2,
      city: input.payload.city?.trim() ?? existing.postal.city,
      region:
        input.payload.region !== undefined ? nullableText(input.payload.region) : existing.postal.region,
      postalCode:
        input.payload.postalCode !== undefined
          ? nullableText(input.payload.postalCode)
          : existing.postal.postalCode,
      countryCode: input.payload.countryCode?.trim() ?? existing.postal.countryCode,
    });

    const updated = await this.addressRepository.update(
      SavedAddress.create(existing.id, {
        userId: existing.userId,
        label: input.payload.label?.trim() ?? existing.label,
        postal,
        location:
          input.payload.location !== undefined
            ? parseLocation(input.payload.location)
            : existing.location,
        isDefault: nextIsDefault,
        status: existing.status,
        marketId: existing.marketId,
        countryCode: existing.countryCode,
      }),
    );
    return toAddressResponse(updated);
  }

  private async clearDefaultForUser(userId: string, exceptId: string): Promise<void> {
    const addresses = await this.addressRepository.findAll({
      userId,
      statuses: [AddressStatus.Active],
    });
    for (const address of addresses) {
      if (!address.isDefault || address.id.value === exceptId) {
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

function parseLocation(location: CoordinatesDto | null): GeoPoint | null {
  if (location === null) {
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
  return GeoPoint.create(latitude, longitude);
}
