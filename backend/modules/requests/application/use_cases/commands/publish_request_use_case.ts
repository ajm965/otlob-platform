import { RequestFailure, RequestId, RequestStatus, ServiceRequest, type IRequestRepository } from '../../../domain';
import type { RequestResponse } from '../../dto';
import { toRequestResponse } from '../../mappers/request_mapper';
import type { IPublishRequestUseCase, PublishRequestUseCaseInput } from './i_publish_request_use_case';

export class PublishRequestUseCase implements IPublishRequestUseCase {
  public constructor(private readonly requestRepository: IRequestRepository) {}

  public async execute(input: PublishRequestUseCaseInput): Promise<RequestResponse> {
    const requestId = requiredText(input.requestId, 'requestId');
    const customerId = requiredText(input.customerId, 'customerId');

    const request = await this.requestRepository.findById(RequestId.from(requestId));
    if (request === null || request.customerId !== customerId) {
      throw new RequestFailure('not_found', 'The requested path was not found.', {
        requestId,
      });
    }

    if (request.status === RequestStatus.Open) {
      return toRequestResponse(request);
    }

    if (request.status !== RequestStatus.Draft) {
      throw new RequestFailure('validation_failed', 'Request cannot be published', {
        fields: [{ field: 'status', code: 'invalid_state' }],
      });
    }

    if (request.location === null) {
      throw new RequestFailure('validation_failed', 'Location required to publish', {
        fields: [{ field: 'location', code: 'required' }],
      });
    }

    if (request.serviceId.trim().length === 0) {
      throw new RequestFailure('validation_failed', 'Required field missing', {
        fields: [{ field: 'serviceId', code: 'required' }],
      });
    }

    const published = ServiceRequest.create(request.id, {
      customerId: request.customerId,
      serviceId: request.serviceId,
      status: RequestStatus.Open,
      description: request.description,
      location: request.location,
      preferredWindow: request.preferredWindow,
      acceptedOfferId: request.acceptedOfferId,
      bookingId: request.bookingId,
      marketId: request.marketId,
      countryCode: request.countryCode,
    });

    const updated = await this.requestRepository.update(published);
    return toRequestResponse(updated);
  }
}

function requiredText(value: string | undefined, field: string): string {
  const trimmed = value?.trim() ?? '';
  if (trimmed.length === 0) {
    throw new RequestFailure('validation_failed', 'Required field missing', {
      fields: [{ field, code: 'required' }],
    });
  }
  return trimmed;
}
