import { AddressFailure, AddressId, AddressStatus, type ILocationRepository } from '../../../domain';
import type { AddressResponse } from '../../dto';
import { toAddressResponse } from '../../mappers/address_mapper';
import type { GetLocationUseCaseInput, IGetLocationUseCase } from './i_get_location_use_case';

export type { GetLocationUseCaseInput };

export class GetLocationUseCase implements IGetLocationUseCase {
  public constructor(private readonly addressRepository: ILocationRepository) {}

  public async execute(input: GetLocationUseCaseInput): Promise<AddressResponse> {
    const id = input.id.trim();
    if (id.length === 0) {
      throw new AddressFailure('validation_failed', 'Required field missing', {
        fields: [{ field: 'addressId', code: 'required' }],
      });
    }
    const address = await this.addressRepository.findById(AddressId.from(id));
    if (
      address === null ||
      address.status !== AddressStatus.Active ||
      address.userId !== input.userId.trim()
    ) {
      throw new AddressFailure('not_found', 'The requested path was not found.', {
        addressId: id,
      });
    }
    return toAddressResponse(address);
  }
}
