import type { IUseCase } from '@otlob/core';
import type { RequestResponse } from '../../dto';

export interface GetRequestUseCaseInput {
  readonly id: string;
  readonly customerId: string;
}

export interface IGetRequestUseCase extends IUseCase<GetRequestUseCaseInput, RequestResponse> {}
