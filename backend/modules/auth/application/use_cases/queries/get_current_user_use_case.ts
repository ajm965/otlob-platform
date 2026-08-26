import { AuthenticationFailure, type IAuthenticationRepository } from '../../../domain';
import type { CurrentUserResponse } from '../../dto';
import { toCurrentUserResponse } from '../../mappers/authentication_mapper';
import type { GetCurrentUserUseCaseInput, IGetCurrentUserUseCase } from './i_get_current_user_use_case';

export class GetCurrentUserUseCase implements IGetCurrentUserUseCase {
  public constructor(private readonly authenticationRepository: IAuthenticationRepository) {}

  public async execute(input: GetCurrentUserUseCaseInput): Promise<CurrentUserResponse> {
    const userId = input.userId.trim();
    if (userId.length === 0) {
      throw new AuthenticationFailure('validation_failed', 'Required field missing', {
        fields: [{ field: 'userId', code: 'required' }],
      });
    }
    const session = await this.authenticationRepository.findByUserId(userId);
    if (session === null) {
      throw new AuthenticationFailure('not_found', 'The requested path was not found.', {
        userId,
      });
    }
    return toCurrentUserResponse(session);
  }
}
