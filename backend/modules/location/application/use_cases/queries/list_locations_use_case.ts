import type { CursorPageResponseDto } from '@otlob/core';
import { AddressStatus, type ILocationRepository } from '../../../domain';
import type { AddressResponse, FindAddressesQueryDto } from '../../dto';
import { toAddressResponse } from '../../mappers/address_mapper';
import type { IListLocationsUseCase } from './i_list_locations_use_case';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export class ListLocationsUseCase implements IListLocationsUseCase {
  public constructor(private readonly addressRepository: ILocationRepository) {}

  public async execute(input: FindAddressesQueryDto): Promise<CursorPageResponseDto<AddressResponse>> {
    const userId = input.userId.trim();
    if (userId.length === 0) {
      throw new Error('userId is required');
    }
    const page = await this.addressRepository.paginate(
      {
        cursor: input.cursor ?? null,
        pageSize: normalizePageSize(input.pageSize),
      },
      {
        userId,
        statuses: [AddressStatus.Active],
        marketId: input.marketId,
        countryCode: input.countryCode,
      },
    );
    return {
      items: page.items.map(toAddressResponse),
      nextCursor: page.pageInfo.nextCursor,
      hasMore: page.pageInfo.hasMore,
    };
  }
}

function normalizePageSize(pageSize: number | undefined): number {
  if (pageSize === undefined || pageSize < 1) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(pageSize, MAX_PAGE_SIZE);
}
