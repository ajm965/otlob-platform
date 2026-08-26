import {
  CompleteRegistrationUseCase,
  CreateLocationUseCase,
  CreateRequestUseCase,
  DeleteLocationUseCase,
  GetCurrentUserUseCase,
  GetLocationUseCase,
  GetRequestUseCase,
  GetServiceUseCase,
  InMemoryAuthenticationRepository,
  ListCategorysUseCase,
  ListLocationsUseCase,
  ListRequestsUseCase,
  ListServicesUseCase,
  PublishRequestUseCase,
  UpdateLocationUseCase,
  createSeededCategoryRepository,
  createSeededRequestRepository,
  createSeededSavedAddressRepository,
  createSeededServiceRepository,
} from '@otlob/backend';
import type { Express } from 'express';
import { loadAppConfig } from '../../config/app_config';
import { Container } from '../../di/container';
import { tokens } from '../../di/tokens';
import { StructuredLogger } from '../../infrastructure/logging/structured_logger';
import { TestIdTokenVerifier } from '../auth/id_token_verifier';
import { createHttpApp } from '../app';

export function createTestHttpContainer(): Container {
  const config = loadAppConfig({ FIREBASE_PROJECT_ID: 'otlob-test', OTLB_ENV: 'development' });
  const container = new Container();
  const addressRepository = createSeededSavedAddressRepository();
  const requestRepository = createSeededRequestRepository();
  const authRepository = new InMemoryAuthenticationRepository();

  container.register(tokens.config, config);
  container.register(tokens.logger, new StructuredLogger(config));
  container.register(tokens.idTokenVerifier, new TestIdTokenVerifier());
  container.register(tokens.listCategoriesUseCase, new ListCategorysUseCase(createSeededCategoryRepository()));
  container.register(tokens.listServicesUseCase, new ListServicesUseCase(createSeededServiceRepository()));
  container.register(tokens.getServiceUseCase, new GetServiceUseCase(createSeededServiceRepository()));
  container.register(
    tokens.createRequestUseCase,
    new CreateRequestUseCase(requestRepository, addressRepository),
  );
  container.register(tokens.getRequestUseCase, new GetRequestUseCase(requestRepository));
  container.register(tokens.listRequestsUseCase, new ListRequestsUseCase(requestRepository));
  container.register(tokens.publishRequestUseCase, new PublishRequestUseCase(requestRepository));
  container.register(tokens.listAddressesUseCase, new ListLocationsUseCase(addressRepository));
  container.register(tokens.getAddressUseCase, new GetLocationUseCase(addressRepository));
  container.register(tokens.createAddressUseCase, new CreateLocationUseCase(addressRepository));
  container.register(tokens.updateAddressUseCase, new UpdateLocationUseCase(addressRepository));
  container.register(tokens.deleteAddressUseCase, new DeleteLocationUseCase(addressRepository));
  container.register(
    tokens.completeRegistrationUseCase,
    new CompleteRegistrationUseCase(authRepository),
  );
  container.register(tokens.getCurrentUserUseCase, new GetCurrentUserUseCase(authRepository));

  return container;
}

export function createTestHttpApp(): Express {
  return createHttpApp(createTestHttpContainer());
}
