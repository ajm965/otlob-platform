import type { IUseCase } from '@otlob/core';
import type { RequestResponse } from '../../dto';

export interface PublishRequestUseCaseInput {
  readonly requestId: string;
  readonly customerId: string;
}

/** Contract only; publish behavior is implemented in PublishRequestUseCase. */
export interface IPublishRequestUseCase extends IUseCase<PublishRequestUseCaseInput, RequestResponse> {}
