import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { MOCK_CUSTOMER_IDS } from '@otlob/backend';
import { TEST_AUTH_HEADERS, authHeaderForUid } from '../auth/test_auth';
import { createTestHttpApp } from '../test/test_http_container';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = http.createServer(createTestHttpApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test('GET /v1/auth/me returns 401 without bearer token', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/auth/me`);
    assert.equal(response.status, 401);
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    assert.equal(body.error.code, 'unauthenticated');
    assert.ok(body.error.requestId.length > 0);
    assert.ok(response.headers.get('x-request-id'));
  });
});

test('GET /v1/auth/me returns 404 before bootstrap', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/auth/me`, {
      headers: TEST_AUTH_HEADERS.offlineCustomer,
    });
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_found');
  });
});

test('POST /v1/auth/bootstrap creates profile and GET /v1/auth/me returns it', async () => {
  await withServer(async (baseUrl) => {
    const uid = 'bootstrap-test-user';
    const auth = authHeaderForUid(uid);

    const bootstrap = await fetch(`${baseUrl}/v1/auth/bootstrap`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth },
      body: JSON.stringify({
        fullName: 'مستخدم تجريبي',
        locale: 'ar',
        primaryRole: 'customer',
      }),
    });
    assert.equal(bootstrap.status, 200);
    const bootstrapBody = (await bootstrap.json()) as {
      data: { id: string; fullName: string; locale: string; primaryRole: string };
    };
    assert.equal(bootstrapBody.data.id, uid);
    assert.equal(bootstrapBody.data.fullName, 'مستخدم تجريبي');
    assert.equal(bootstrapBody.data.locale, 'ar');
    assert.equal(bootstrapBody.data.primaryRole, 'customer');

    const me = await fetch(`${baseUrl}/v1/auth/me`, { headers: auth });
    assert.equal(me.status, 200);
    const meBody = (await me.json()) as { data: { id: string; fullName: string } };
    assert.equal(meBody.data.id, uid);
    assert.equal(meBody.data.fullName, 'مستخدم تجريبي');
  });
});

test('POST /auth/bootstrap legacy path is registered', async () => {
  await withServer(async (baseUrl) => {
    const uid = 'legacy-bootstrap-user';
    const response = await fetch(`${baseUrl}/auth/bootstrap`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaderForUid(uid) },
      body: JSON.stringify({
        fullName: 'Legacy User',
        locale: 'en',
        primaryRole: 'customer',
      }),
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as { data: { id: string; locale: string } };
    assert.equal(body.data.id, uid);
    assert.equal(body.data.locale, 'en');
  });
});

test('PATCH /v1/auth/me returns 501 not_implemented', async () => {
  await withServer(async (baseUrl) => {
    const uid = MOCK_CUSTOMER_IDS.offline;
    await fetch(`${baseUrl}/v1/auth/bootstrap`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaderForUid(uid) },
      body: JSON.stringify({ fullName: 'Offline', locale: 'ar', primaryRole: 'customer' }),
    });

    const response = await fetch(`${baseUrl}/v1/auth/me`, {
      method: 'PATCH',
      headers: TEST_AUTH_HEADERS.offlineCustomer,
    });
    assert.equal(response.status, 501);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_implemented');
  });
});
