import { MOCK_ADDRESS_USER_IDS } from '@otlob/backend';
import { MOCK_CUSTOMER_IDS } from '@otlob/backend';

export const TEST_AUTH_HEADERS = {
  offlineCustomer: authHeaderForUid(MOCK_CUSTOMER_IDS.offline),
  otherCustomer: authHeaderForUid(MOCK_CUSTOMER_IDS.other),
} as const;

export function authHeaderForUid(uid: string): Record<string, string> {
  return {
    Authorization: `Bearer test-token-${uid}`,
  };
}

export function authHeadersForOfflineCustomer(): Record<string, string> {
  return authHeaderForUid(MOCK_ADDRESS_USER_IDS.offline);
}
