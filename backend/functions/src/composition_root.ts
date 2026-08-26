import {
  CompleteRegistrationUseCase,
  CreateRequestUseCase,
  CreateLocationUseCase,
  DeleteLocationUseCase,
  FirestoreAuthenticationRepository,
  FirestoreRequestRepository,
  FirestoreSavedAddressRepository,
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
  type ILocationRepository,
  type IRequestRepository,
} from '@otlob/backend';
import { loadAppConfig, type AppConfig } from './config/app_config';
import {
  readAddressRepositoryMode,
  readAuthRepositoryMode,
  readAuthVerifierMode,
  readRequestRepositoryMode,
} from './config/runtime_modes';
import { Container } from './di/container';
import { tokens } from './di/tokens';
import { FirebaseIdTokenVerifier, TestIdTokenVerifier } from './http/auth/id_token_verifier';
import { initializeFirebaseAdmin } from './infrastructure/firebase/admin_app';
import { getPlatformFirestore } from './infrastructure/firebase/firestore_client';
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
  const firestore = getPlatformFirestore(firebaseApp);

  const categoryRepository = createSeededCategoryRepository();
  const serviceRepository = createSeededServiceRepository();
  const requestRepository = createRequestRepository(env, firestore);
  const addressRepository = createAddressRepository(env, firestore);
  const authenticationRepository =
    readAuthRepositoryMode(env) === 'firestore'
      ? new FirestoreAuthenticationRepository(firestore)
      : new InMemoryAuthenticationRepository();
  const idTokenVerifier =
    readAuthVerifierMode(env) === 'firebase'
      ? new FirebaseIdTokenVerifier(firebaseApp)
      : new TestIdTokenVerifier();

  const container = new Container();
  container.register(tokens.config, config);
  container.register(tokens.logger, logger);
  container.register(tokens.firebaseApp, firebaseApp);
  container.register(tokens.idTokenVerifier, idTokenVerifier);
  container.register(tokens.listCategoriesUseCase, new ListCategorysUseCase(categoryRepository));
  container.register(tokens.listServicesUseCase, new ListServicesUseCase(serviceRepository));
  container.register(tokens.getServiceUseCase, new GetServiceUseCase(serviceRepository));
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
    new CompleteRegistrationUseCase(authenticationRepository),
  );
  container.register(tokens.getCurrentUserUseCase, new GetCurrentUserUseCase(authenticationRepository));

  logger.info('platform_bootstrapped', {
    module: 'platform',
    action: 'bootstrap',
    addressRepository: readAddressRepositoryMode(env),
    authRepository: readAuthRepositoryMode(env),
    requestRepository: readRequestRepositoryMode(env),
    authVerifier: readAuthVerifierMode(env),
  });

  return { container, config };
}

function createAddressRepository(
  env: NodeJS.ProcessEnv,
  firestore: ReturnType<typeof getPlatformFirestore>,
): ILocationRepository {
  return readAddressRepositoryMode(env) === 'firestore'
    ? new FirestoreSavedAddressRepository(firestore)
    : createSeededSavedAddressRepository();
}

function createRequestRepository(
  env: NodeJS.ProcessEnv,
  firestore: ReturnType<typeof getPlatformFirestore>,
): IRequestRepository {
  return readRequestRepositoryMode(env) === 'firestore'
    ? new FirestoreRequestRepository(firestore)
    : createSeededRequestRepository();
}
