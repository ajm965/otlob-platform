import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  AuthenticationSession,
  AuthenticationState,
  type IAuthenticationRepository,
} from '../../domain';

const USERS_COLLECTION = 'users';

export class FirestoreAuthenticationRepository implements IAuthenticationRepository {
  public constructor(private readonly firestore: Firestore) {}

  public async save(session: AuthenticationSession): Promise<void> {
    const userId = session.userId?.trim() ?? '';
    if (userId.length === 0) {
      throw new Error('Cannot persist authentication session without userId.');
    }
    const ref = this.collection().doc(userId);
    const now = FieldValue.serverTimestamp();
    const existing = await ref.get();
    await ref.set(
      {
        uid: userId,
        fullName: session.fullName,
        locale: session.locale,
        primaryRole: session.primaryRole,
        phoneE164: session.phoneE164.length > 0 ? session.phoneE164 : null,
        status: 'active',
        roles: session.primaryRole ? [session.primaryRole] : ['customer'],
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
      },
      { merge: true },
    );
  }

  public async findByPhone(phoneE164: string): Promise<AuthenticationSession | null> {
    const snapshot = await this.collection().where('phoneE164', '==', phoneE164).limit(1).get();
    const doc = snapshot.docs[0];
    if (doc === undefined) {
      return null;
    }
    return fromFirestoreDocument(doc.id, doc.data());
  }

  public async findByUserId(userId: string): Promise<AuthenticationSession | null> {
    const snapshot = await this.collection().doc(userId.trim()).get();
    if (!snapshot.exists) {
      return null;
    }
    return fromFirestoreDocument(snapshot.id, snapshot.data());
  }

  private collection() {
    return this.firestore.collection(USERS_COLLECTION);
  }
}

function fromFirestoreDocument(
  userId: string,
  data: FirebaseFirestore.DocumentData | undefined,
): AuthenticationSession | null {
  if (data === undefined) {
    return null;
  }
  const fullName = nullableString(data.fullName);
  const locale = asLocale(data.locale);
  const primaryRole = asPrimaryRole(data.primaryRole);
  if (fullName === null || locale === null || primaryRole === null) {
    return null;
  }
  return AuthenticationSession.create({
    phoneE164: nullableString(data.phoneE164) ?? '',
    state: AuthenticationState.Authenticated,
    userId,
    fullName,
    locale,
    primaryRole,
  });
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : null;
}

function asLocale(value: unknown): 'ar' | 'en' | null {
  return value === 'ar' || value === 'en' ? value : null;
}

function asPrimaryRole(
  value: unknown,
): 'customer' | 'technician' | 'company_operator' | null {
  return value === 'customer' || value === 'technician' || value === 'company_operator'
    ? value
    : null;
}
