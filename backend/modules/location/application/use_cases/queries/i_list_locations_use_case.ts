import type { CursorPageResponseDto, IUseCase } from '@otlob/core';
import type { AddressResponse } from '../../dto';
import type { FindAddressesQueryDto } from '../../dto/queries/address_query_dto';

/** Contract only; no listing behavior is implemented. */
export interface IListLocationsUseCase
  extends IUseCase<FindAddressesQueryDto, CursorPageResponseDto<AddressResponse>> {}
