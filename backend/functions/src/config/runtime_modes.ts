export type AddressRepositoryMode = 'memory' | 'firestore';
export type AuthRepositoryMode = 'memory' | 'firestore';
export type RequestRepositoryMode = 'memory' | 'firestore';
export type AuthVerifierMode = 'test' | 'firebase';

export function readAddressRepositoryMode(env: {
  readonly OTLB_ADDRESS_REPOSITORY?: string;
  readonly K_SERVICE?: string;
  readonly FUNCTION_TARGET?: string;
}): AddressRepositoryMode {
  const explicit = env.OTLB_ADDRESS_REPOSITORY?.trim().toLowerCase();
  if (explicit === 'memory' || explicit === 'firestore') {
    return explicit;
  }
  if (env.K_SERVICE || env.FUNCTION_TARGET) {
    return 'firestore';
  }
  return 'memory';
}

export function readAuthRepositoryMode(env: {
  readonly OTLB_AUTH_REPOSITORY?: string;
  readonly K_SERVICE?: string;
  readonly FUNCTION_TARGET?: string;
}): AuthRepositoryMode {
  const explicit = env.OTLB_AUTH_REPOSITORY?.trim().toLowerCase();
  if (explicit === 'memory' || explicit === 'firestore') {
    return explicit;
  }
  if (env.K_SERVICE || env.FUNCTION_TARGET) {
    return 'firestore';
  }
  return 'memory';
}

export function readRequestRepositoryMode(env: {
  readonly OTLB_REQUEST_REPOSITORY?: string;
  readonly K_SERVICE?: string;
  readonly FUNCTION_TARGET?: string;
}): RequestRepositoryMode {
  const explicit = env.OTLB_REQUEST_REPOSITORY?.trim().toLowerCase();
  if (explicit === 'memory' || explicit === 'firestore') {
    return explicit;
  }
  if (env.K_SERVICE || env.FUNCTION_TARGET) {
    return 'firestore';
  }
  return 'memory';
}

export function readAuthVerifierMode(env: {
  readonly OTLB_AUTH_VERIFIER?: string;
  readonly K_SERVICE?: string;
  readonly FUNCTION_TARGET?: string;
}): AuthVerifierMode {
  const explicit = env.OTLB_AUTH_VERIFIER?.trim().toLowerCase();
  if (explicit === 'test' || explicit === 'firebase') {
    return explicit;
  }
  if (env.K_SERVICE || env.FUNCTION_TARGET) {
    return 'firebase';
  }
  return 'test';
}
