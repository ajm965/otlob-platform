/** Verified caller identity derived from a Firebase ID token (or test verifier). */
export interface AuthenticatedPrincipal {
  readonly uid: string;
}

export function createAuthenticatedPrincipal(uid: string): AuthenticatedPrincipal {
  const trimmed = uid.trim();
  if (trimmed.length === 0) {
    throw new Error('Authenticated principal uid is required.');
  }
  return { uid: trimmed };
}
