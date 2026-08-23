import {
  AddressFailure,
  AddressId,
  AddressStatus,
  SavedAddress,
  type ILocationRepository,
} from '../../../domain';
import type { DeleteLocationUseCaseInput, DeleteLocationUseCaseOutput } from './i_delete_location_use_case';
import type { IDeleteLocationUseCase } from './i_delete_location_use_case';

export type { DeleteLocationUseCaseInput };

export class DeleteLocationUseCase implements IDeleteLocationUseCase {
  public constructor(private readonly addressRepository: ILocationRepository) {}

  public async execute(input: DeleteLocationUseCaseInput): Promise<DeleteLocationUseCaseOutput> {
    const id = input.id.trim();
    if (id.length === 0) {
      throw new AddressFailure('validation_failed', 'Required field missing', {
        fields: [{ field: 'addressId', code: 'required' }],
      });
    }
    const userId = input.userId.trim();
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

    await this.addressRepository.update(
      SavedAddress.create(existing.id, {
        userId: existing.userId,
        label: existing.label,
        postal: existing.postal,
        location: existing.location,
        isDefault: false,
        status: AddressStatus.Archived,
        marketId: existing.marketId,
        countryCode: existing.countryCode,
      }),
    );
    return { id };
  }
}
