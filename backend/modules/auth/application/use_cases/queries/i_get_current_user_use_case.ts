import type { IUseCase } from '@otlob/core';
import type { CurrentUserResponse } from '../../dto';

export interface GetCurrentUserUseCaseInput {
  readonly userId: string;
}

export interface IGetCurrentUserUseCase extends IUseCase<GetCurrentUserUseCaseInput, CurrentUserResponse> {}
