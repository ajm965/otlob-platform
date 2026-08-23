import type { EntityIdDto, IUseCase } from '@otlob/core';
import type { AddressResponse, UpdateAddressRequest } from '../../dto';

export interface UpdateLocationUseCaseInput extends EntityIdDto {
  readonly payload: UpdateAddressRequest;
}

export interface IUpdateLocationUseCase extends IUseCase<UpdateLocationUseCaseInput, AddressResponse> {}
