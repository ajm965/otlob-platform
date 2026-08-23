import type { EntityIdDto, IUseCase } from '@otlob/core';
import type { AddressResponse } from '../../dto';

export interface GetLocationUseCaseInput extends EntityIdDto {
  readonly userId: string;
}

/** Contract only; no retrieval behavior is implemented. */
export interface IGetLocationUseCase extends IUseCase<GetLocationUseCaseInput, AddressResponse> {}
