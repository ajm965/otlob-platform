import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { MOCK_ADDRESS_IDS } from '@otlob/backend';
import { TEST_AUTH_HEADERS } from '../auth/test_auth';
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

function offlineAuth(extra?: Record<string, string>): Record<string, string> {
  return { ...TEST_AUTH_HEADERS.offlineCustomer, ...extra };
}

test('GET /v1/addresses returns 401 without bearer token', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses`);
    assert.equal(response.status, 401);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'unauthenticated');
  });
});

test('GET /v1/addresses lists only offline customer active addresses', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses`, { headers: offlineAuth() });
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      data: { items: Array<{ id: string; label: string }> };
    };
    assert.equal(body.data.items.length, 2);
    assert.deepEqual(
      body.data.items.map((item) => item.id),
      [MOCK_ADDRESS_IDS.home, MOCK_ADDRESS_IDS.work],
    );
    assert.equal(body.data.items[0]?.label, 'المنزل');
  });
});

test('GET /v1/addresses/:id returns one address', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses/${MOCK_ADDRESS_IDS.home}`, {
      headers: offlineAuth(),
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as { data: { id: string; location: { latitude: number } } };
    assert.equal(body.data.id, MOCK_ADDRESS_IDS.home);
    assert.equal(body.data.location.latitude, 24.7136);
  });
});

test('GET /v1/addresses/:id returns 404 for unknown ids', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses/missing-address`, {
      headers: offlineAuth(),
    });
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_found');
  });
});

test('POST /v1/addresses creates a new address', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        label: 'استراحة',
        line1: 'حي الياسمين',
        city: 'الرياض',
        countryCode: 'SA',
        location: { latitude: 24.72, longitude: 46.68 },
        isDefault: false,
      }),
    });
    assert.equal(response.status, 201);
    const body = (await response.json()) as { data: { id: string; label: string } };
    assert.equal(body.data.id, 'addr-004');
    assert.equal(body.data.label, 'استراحة');
  });
});

test('PATCH /v1/addresses/:id updates an address', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses/${MOCK_ADDRESS_IDS.work}`, {
      method: 'PATCH',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({ label: 'مكتب محدث' }),
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as { data: { label: string } };
    assert.equal(body.data.label, 'مكتب محدث');
  });
});

test('DELETE /v1/addresses/:id soft-deletes an address', async () => {
  await withServer(async (baseUrl) => {
    const deleted = await fetch(`${baseUrl}/v1/addresses/${MOCK_ADDRESS_IDS.work}`, {
      method: 'DELETE',
      headers: offlineAuth(),
    });
    assert.equal(deleted.status, 200);

    const missing = await fetch(`${baseUrl}/v1/addresses/${MOCK_ADDRESS_IDS.work}`, {
      headers: offlineAuth(),
    });
    assert.equal(missing.status, 404);

    const listed = await fetch(`${baseUrl}/v1/addresses`, { headers: offlineAuth() });
    const body = (await listed.json()) as { data: { items: Array<{ id: string }> } };
    assert.equal(body.data.items.length, 1);
    assert.equal(body.data.items[0]?.id, MOCK_ADDRESS_IDS.home);
  });
});

test('POST /v1/addresses rejects invalid latitude', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        label: 'Bad',
        line1: 'Street',
        city: 'Riyadh',
        countryCode: 'SA',
        location: { latitude: 120, longitude: 46.7 },
      }),
    });
    assert.equal(response.status, 400);
    const body = (await response.json()) as {
      error: { code: string; details: { fields: Array<{ field: string }> } };
    };
    assert.equal(body.error.code, 'validation_failed');
    assert.equal(body.error.details.fields[0]?.field, 'location.latitude');
  });
});

test('other customer addresses are isolated from offline customer list', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses`, { headers: offlineAuth() });
    const body = (await response.json()) as { data: { items: Array<{ id: string }> } };
    assert.ok(body.data.items.every((item) => item.id !== MOCK_ADDRESS_IDS.otherCustomer));
  });
});

test('other customer cannot read offline customer address by id', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/addresses/${MOCK_ADDRESS_IDS.home}`, {
      headers: TEST_AUTH_HEADERS.otherCustomer,
    });
    assert.equal(response.status, 404);
  });
});
