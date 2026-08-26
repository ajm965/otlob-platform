import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { App } from 'firebase-admin/app';

export function getPlatformFirestore(firebaseApp: App): Firestore {
  return getFirestore(firebaseApp);
}
