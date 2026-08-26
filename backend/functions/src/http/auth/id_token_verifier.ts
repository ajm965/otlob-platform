import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { App } from 'firebase-admin/app';
import { createAuthenticatedPrincipal, type AuthenticatedPrincipal } from './authenticated_principal';

export interface IdTokenVerifier {
  verify(token: string): Promise<AuthenticatedPrincipal>;
}

export class FirebaseIdTokenVerifier implements IdTokenVerifier {
  public constructor(private readonly firebaseApp: App) {}

  public async verify(token: string): Promise<AuthenticatedPrincipal> {
    const trimmed = token.trim();
    if (trimmed.length === 0) {
      throw new Error('Missing ID token.');
    }
    const decoded: DecodedIdToken = await getAuth(this.firebaseApp).verifyIdToken(trimmed);
    return createAuthenticatedPrincipal(decoded.uid);
  }
}

/** Maps `test-token-<uid>` bearer values to principals for unit/integration tests. */
export class TestIdTokenVerifier implements IdTokenVerifier {
  public async verify(token: string): Promise<AuthenticatedPrincipal> {
    const trimmed = token.trim();
    const prefix = 'test-token-';
    if (!trimmed.startsWith(prefix) || trimmed.length <= prefix.length) {
      throw new Error('Invalid test token.');
    }
    return createAuthenticatedPrincipal(trimmed.slice(prefix.length));
  }
}
