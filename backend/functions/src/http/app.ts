import express, { type Express } from 'express';
import type { AppConfig } from '../config/app_config';
import { Container } from '../di/container';
import { tokens } from '../di/tokens';
import { createAuthMiddleware } from './auth/auth_middleware';
import type { IdTokenVerifier } from './auth/id_token_verifier';
import type { Logger } from '../infrastructure/logging/logger';
import { errorHandlerMiddleware } from './middleware/error_handler_middleware';
import { loggingMiddleware } from './middleware/logging_middleware';
import { notFoundMiddleware } from './middleware/not_found_middleware';
import { requestIdMiddleware } from './middleware/request_id_middleware';
import { registerAddressRoutes } from './routes/address_routes';
import { registerAuthRoutes } from './routes/auth_routes';
import { registerCatalogRoutes } from './routes/catalog_routes';
import { registerHealthRoute } from './routes/health_route';
import { registerRequestRoutes } from './routes/request_routes';
import { registerVersionRoute } from './routes/version_route';
import type {
  ICompleteRegistrationUseCase,
  ICreateLocationUseCase,
  ICreateRequestUseCase,
  IDeleteLocationUseCase,
  IGetCurrentUserUseCase,
  IGetLocationUseCase,
  IGetRequestUseCase,
  IGetServiceUseCase,
  IListCategorysUseCase,
  IListLocationsUseCase,
  IListRequestsUseCase,
  IListServicesUseCase,
  IPublishRequestUseCase,
  IUpdateLocationUseCase,
} from '@otlob/backend';

export function createHttpApp(container: Container): Express {
  const config = container.resolve<AppConfig>(tokens.config);
  const logger = container.resolve<Logger>(tokens.logger);
  const idTokenVerifier = container.resolve<IdTokenVerifier>(tokens.idTokenVerifier);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(loggingMiddleware(logger));

  const listCategories = container.resolve<IListCategorysUseCase>(tokens.listCategoriesUseCase);
  const listServices = container.resolve<IListServicesUseCase>(tokens.listServicesUseCase);
  const getService = container.resolve<IGetServiceUseCase>(tokens.getServiceUseCase);
  const createRequest = container.resolve<ICreateRequestUseCase>(tokens.createRequestUseCase);
  const getRequest = container.resolve<IGetRequestUseCase>(tokens.getRequestUseCase);
  const listRequests = container.resolve<IListRequestsUseCase>(tokens.listRequestsUseCase);
  const publishRequest = container.resolve<IPublishRequestUseCase>(tokens.publishRequestUseCase);
  const listAddresses = container.resolve<IListLocationsUseCase>(tokens.listAddressesUseCase);
  const getAddress = container.resolve<IGetLocationUseCase>(tokens.getAddressUseCase);
  const createAddress = container.resolve<ICreateLocationUseCase>(tokens.createAddressUseCase);
  const updateAddress = container.resolve<IUpdateLocationUseCase>(tokens.updateAddressUseCase);
  const deleteAddress = container.resolve<IDeleteLocationUseCase>(tokens.deleteAddressUseCase);
  const completeRegistration = container.resolve<ICompleteRegistrationUseCase>(
    tokens.completeRegistrationUseCase,
  );
  const getCurrentUser = container.resolve<IGetCurrentUserUseCase>(tokens.getCurrentUserUseCase);

  registerHealthRoute(app, config);
  registerVersionRoute(app, config);
  registerCatalogRoutes(app, { listCategories, listServices, getService });

  const protectedRouter = express.Router();
  protectedRouter.use(createAuthMiddleware(idTokenVerifier));
  registerAuthRoutes(protectedRouter, { completeRegistration, getCurrentUser });
  registerRequestRoutes(protectedRouter, { createRequest, getRequest, listRequests, publishRequest });
  registerAddressRoutes(protectedRouter, {
    listAddresses,
    getAddress,
    createAddress,
    updateAddress,
    deleteAddress,
  });
  app.use(protectedRouter);

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware(logger));

  return app;
}
