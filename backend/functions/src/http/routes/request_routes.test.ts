import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { MOCK_REQUEST_IDS } from '@otlob/backend';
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

test('POST /v1/requests returns 401 without bearer token', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serviceId: 'pipe-repair', description: 'No auth' }),
    });
    assert.equal(response.status, 401);
  });
});

test('POST /v1/requests creates a deterministic draft from supported fields only', async () => {
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Kitchen leak',
        preferredTimeStart: '2026-08-20T08:00:00.000Z',
        preferredTimeEnd: '2026-08-20T12:00:00.000Z',
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as {
      data: { id: string; status: string; description: string; location: null };
    };
    assert.equal(createdBody.data.id, 'req-004');
    assert.equal(createdBody.data.status, 'draft');
    assert.equal(createdBody.data.description, 'Kitchen leak');
    assert.equal(createdBody.data.location, null);

    const loaded = await fetch(`${baseUrl}/v1/requests/req-004`, { headers: offlineAuth() });
    assert.equal(loaded.status, 200);
    const loadedBody = (await loaded.json()) as { data: { id: string } };
    assert.equal(loadedBody.data.id, 'req-004');
  });
});

test('POST /v1/requests rejects documented-but-unmapped fields and does not persist', async () => {
  await withServer(async (baseUrl) => {
    const cases: Array<{ body: Record<string, unknown>; field: string }> = [
      { field: 'title', body: { serviceId: 'pipe-repair', description: 'Kitchen leak', title: 'A title' } },
      {
        field: 'budgetMinHalalas',
        body: { serviceId: 'pipe-repair', description: 'Kitchen leak', budgetMinHalalas: 1000 },
      },
      {
        field: 'budgetMaxHalalas',
        body: { serviceId: 'pipe-repair', description: 'Kitchen leak', budgetMaxHalalas: 5000 },
      },
      { field: 'mediaUrls', body: { serviceId: 'pipe-repair', description: 'Kitchen leak', mediaUrls: [] } },
    ];

    for (const testCase of cases) {
      const response = await fetch(`${baseUrl}/v1/requests`, {
        method: 'POST',
        headers: offlineAuth({ 'content-type': 'application/json' }),
        body: JSON.stringify(testCase.body),
      });
      assert.equal(response.status, 400, testCase.field);
      const body = (await response.json()) as {
        error: { code: string; details: { fields: Array<{ field: string }> } };
      };
      assert.equal(body.error.code, 'validation_failed', testCase.field);
      assert.equal(body.error.details.fields[0]?.field, testCase.field);
    }

    const listed = await fetch(`${baseUrl}/v1/requests`, { headers: offlineAuth() });
    assert.equal(listed.status, 200);
    const listedBody = (await listed.json()) as { data: { items: Array<{ id: string }> } };
    assert.deepEqual(
      listedBody.data.items.map((item) => item.id),
      [MOCK_REQUEST_IDS.draftMine, MOCK_REQUEST_IDS.openMine],
    );

    const created = await fetch(`${baseUrl}/v1/requests/req-004`, { headers: offlineAuth() });
    assert.equal(created.status, 404);
  });
});

test('GET /v1/requests lists only the offline customer requests', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, { headers: offlineAuth() });
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      data: { items: Array<{ id: string; customerId: string }>; nextPageToken: string | null };
    };
    assert.equal(body.data.items.length, 2);
    assert.deepEqual(
      body.data.items.map((item) => item.id),
      [MOCK_REQUEST_IDS.draftMine, MOCK_REQUEST_IDS.openMine],
    );
    assert.ok(body.data.items.every((item) => item.customerId === 'offline-customer'));
    assert.equal(body.data.nextPageToken, null);
  });
});

test('GET /v1/requests?status=draft filters and undocumented routes stay unregistered', async () => {
  await withServer(async (baseUrl) => {
    const drafts = await fetch(`${baseUrl}/v1/requests?status=draft`, { headers: offlineAuth() });
    assert.equal(drafts.status, 200);
    const draftsBody = (await drafts.json()) as { data: { items: Array<{ id: string }> } };
    assert.equal(draftsBody.data.items.length, 1);
    assert.equal(draftsBody.data.items[0]?.id, MOCK_REQUEST_IDS.draftMine);

    const invalid = await fetch(`${baseUrl}/v1/requests?status=pending`, { headers: offlineAuth() });
    assert.equal(invalid.status, 400);
    const invalidBody = (await invalid.json()) as { error: { code: string } };
    assert.equal(invalidBody.error.code, 'validation_failed');

    const publish = await fetch(`${baseUrl}/v1/requests/${MOCK_REQUEST_IDS.draftMine}/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(publish.status, 400);
    const publishBody = (await publish.json()) as { error: { code: string } };
    assert.equal(publishBody.error.code, 'validation_failed');

    const nearby = await fetch(`${baseUrl}/v1/provider/requests/nearby`);
    assert.equal(nearby.status, 401);
  });
});

test('GET /requests/:id returns 404 for unknown ids and documented path is registered', async () => {
  await withServer(async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/requests/missing-request`, { headers: offlineAuth() });
    assert.equal(missing.status, 404);
    const body = (await missing.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_found');

    const listed = await fetch(`${baseUrl}/requests`, { headers: offlineAuth() });
    assert.equal(listed.status, 200);
  });
});

test('POST /v1/requests without serviceId returns validation_failed', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({ description: 'No service' }),
    });
    assert.equal(response.status, 400);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'validation_failed');
  });
});

test('POST /v1/requests persists a valid location', async () => {
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Leak with location',
        location: { latitude: 24.7, longitude: 46.7 },
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as {
      data: { id: string; location: { latitude: number; longitude: number } | null };
    };
    assert.equal(createdBody.data.id, 'req-004');
    assert.deepEqual(createdBody.data.location, { latitude: 24.7, longitude: 46.7 });

    const loaded = await fetch(`${baseUrl}/v1/requests/req-004`, { headers: offlineAuth() });
    assert.equal(loaded.status, 200);
    const loadedBody = (await loaded.json()) as {
      data: { location: { latitude: number; longitude: number } | null };
    };
    assert.deepEqual(loadedBody.data.location, { latitude: 24.7, longitude: 46.7 });
  });
});

test('POST /v1/requests rejects invalid latitude and longitude', async () => {
  await withServer(async (baseUrl) => {
    const latitudeResponse = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Bad latitude',
        location: { latitude: 91, longitude: 46.7 },
      }),
    });
    assert.equal(latitudeResponse.status, 400);
    const latitudeBody = (await latitudeResponse.json()) as {
      error: { code: string; details: { fields: Array<{ field: string }> } };
    };
    assert.equal(latitudeBody.error.code, 'validation_failed');
    assert.equal(latitudeBody.error.details.fields[0]?.field, 'location.latitude');

    const longitudeResponse = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Bad longitude',
        location: { latitude: 24.7, longitude: 181 },
      }),
    });
    assert.equal(longitudeResponse.status, 400);
    const longitudeBody = (await longitudeResponse.json()) as {
      error: { code: string; details: { fields: Array<{ field: string }> } };
    };
    assert.equal(longitudeBody.error.code, 'validation_failed');
    assert.equal(longitudeBody.error.details.fields[0]?.field, 'location.longitude');
  });
});

test('POST /v1/requests resolves addressId to location without storing addressId', async () => {
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Leak via saved address',
        addressId: 'addr-001',
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as {
      data: {
        id: string;
        location: { latitude: number; longitude: number } | null;
        addressId?: unknown;
      };
    };
    assert.equal(createdBody.data.id, 'req-004');
    assert.deepEqual(createdBody.data.location, { latitude: 24.7136, longitude: 46.6753 });
    assert.equal('addressId' in createdBody.data, false);

    const loaded = await fetch(`${baseUrl}/v1/requests/req-004`, { headers: offlineAuth() });
    assert.equal(loaded.status, 200);
    const loadedBody = (await loaded.json()) as {
      data: { location: { latitude: number; longitude: number } | null; addressId?: unknown };
    };
    assert.deepEqual(loadedBody.data.location, { latitude: 24.7136, longitude: 46.6753 });
    assert.equal('addressId' in loadedBody.data, false);
  });
});

test('POST /v1/requests rejects addressId and location together', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Conflict',
        addressId: 'addr-001',
        location: { latitude: 24.7, longitude: 46.7 },
      }),
    });
    assert.equal(response.status, 400);
    const body = (await response.json()) as {
      error: { code: string; details: { fields: Array<{ field: string }> } };
    };
    assert.equal(body.error.code, 'validation_failed');
    const fields = body.error.details.fields.map((item) => item.field).sort();
    assert.deepEqual(fields, ['addressId', 'location']);
  });
});

test('POST /v1/requests returns not_found for unknown addressId', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Missing address',
        addressId: 'addr-missing',
      }),
    });
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_found');
  });
});

test('POST /v1/requests returns not_found when addressId belongs to another customer', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Other customer address',
        addressId: 'addr-003',
      }),
    });
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'not_found');
  });
});

test('POST /v1/requests/:requestId/publish returns 401 without bearer token', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/requests/${MOCK_REQUEST_IDS.draftMine}/publish`, {
      method: 'POST',
    });
    assert.equal(response.status, 401);
  });
});

test('POST /v1/requests/:requestId/publish opens a draft with location', async () => {
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Publish me',
        location: { latitude: 24.71, longitude: 46.67 },
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as { data: { id: string; status: string } };
    assert.equal(createdBody.data.status, 'draft');

    const published = await fetch(`${baseUrl}/v1/requests/${createdBody.data.id}/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(published.status, 200);
    const publishedBody = (await published.json()) as { data: { id: string; status: string } };
    assert.equal(publishedBody.data.id, createdBody.data.id);
    assert.equal(publishedBody.data.status, 'open');

    const again = await fetch(`${baseUrl}/v1/requests/${createdBody.data.id}/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(again.status, 200);
    const againBody = (await again.json()) as { data: { status: string } };
    assert.equal(againBody.data.status, 'open');
  });
});

test('POST /v1/requests/:requestId/publish resolves addressId then opens request', async () => {
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/requests`, {
      method: 'POST',
      headers: offlineAuth({ 'content-type': 'application/json' }),
      body: JSON.stringify({
        serviceId: 'pipe-repair',
        description: 'Publish via address',
        addressId: 'addr-001',
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as { data: { id: string } };

    const published = await fetch(`${baseUrl}/v1/requests/${createdBody.data.id}/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(published.status, 200);
    const publishedBody = (await published.json()) as {
      data: { status: string; location: { latitude: number; longitude: number } | null };
    };
    assert.equal(publishedBody.data.status, 'open');
    assert.deepEqual(publishedBody.data.location, { latitude: 24.7136, longitude: 46.6753 });
  });
});

test('POST /v1/requests/:requestId/publish returns not_found for unknown or other customer requests', async () => {
  await withServer(async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/v1/requests/missing-request/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(missing.status, 404);

    const other = await fetch(`${baseUrl}/v1/requests/${MOCK_REQUEST_IDS.openOther}/publish`, {
      method: 'POST',
      headers: offlineAuth(),
    });
    assert.equal(other.status, 404);
  });
});
