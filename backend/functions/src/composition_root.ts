import {
  CreateRequestUseCase,
  CreateLocationUseCase,
  DeleteLocationUseCase,
  GetLocationUseCase,
  GetRequestUseCase,
  GetServiceUseCase,
  ListCategorysUseCase,
  ListLocationsUseCase,
  ListRequestsUseCase,
  ListServicesUseCase,
  UpdateLocationUseCase,
  createSeededSavedAddressRepository,
  createSeededCategoryRepository,
  createSeededRequestRepository,
  createSeededServiceRepository,
} from '@otlob/backend';
import { loadAppConfig, type AppConfig } from './config/app_config';
import { Container } from './di/container';
import { tokens } from './di/tokens';
import { initializeFirebaseAdmin } from './infrastructure/firebase/admin_app';
import type { Logger } from './infrastructure/logging/logger';
import { StructuredLogger } from './infrastructure/logging/structured_logger';

export interface CompositionRoot {
  readonly container: Container;
  readonly config: AppConfig;
}

export function createCompositionRoot(env: NodeJS.ProcessEnv = process.env): CompositionRoot {
  const config = loadAppConfig(env);
  const logger: Logger = new StructuredLogger(config);
  const firebaseApp = initializeFirebaseAdmin(config);

  const categoryRepository = createSeededCategoryRepository();
  const serviceRepository = createSeededServiceRepository();
  const requestRepository = createSeededRequestRepository();
  const addressRepository = createSeededSavedAddressRepository();

  const container = new Container();
  container.register(tokens.config, config);
  container.register(tokens.logger, logger);
  container.register(tokens.firebaseApp, firebaseApp);
  container.register(tokens.listCategoriesUseCase, new ListCategorysUseCase(categoryRepository));
  container.register(tokens.listServicesUseCase, new ListServicesUseCase(serviceRepository));
  container.register(tokens.getServiceUseCase, new GetServiceUseCase(serviceRepository));
  container.register(
    tokens.createRequestUseCase,
    new CreateRequestUseCase(requestRepository, addressRepository),
  );
  container.register(tokens.getRequestUseCase, new GetRequestUseCase(requestRepository));
  container.register(tokens.listRequestsUseCase, new ListRequestsUseCase(requestRepository));
  container.register(tokens.listAddressesUseCase, new ListLocationsUseCase(addressRepository));
  container.register(tokens.getAddressUseCase, new GetLocationUseCase(addressRepository));
  container.register(tokens.createAddressUseCase, new CreateLocationUseCase(addressRepository));
  container.register(tokens.updateAddressUseCase, new UpdateLocationUseCase(addressRepository));
  container.register(tokens.deleteAddressUseCase, new DeleteLocationUseCase(addressRepository));

  logger.info('platform_bootstrapped', {
    module: 'platform',
    action: 'bootstrap',
  });

  return { container, config };
}
