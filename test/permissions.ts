import assert from 'node:assert/strict';
import { test } from 'node:test';

// The same permission tests run in all three CI jobs. Only where the API and Postgres come from changes.
export function permissionTests(baseUrl: () => string): void {
  const call = (path: string, token?: string, init: RequestInit = {}) =>
    fetch(baseUrl() + path, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });

  // #region suite
  test('Postgres runs with the flags the job passed (fsync=off)', async () => {
    const res = await call('/health');
    assert.equal(res.status, 200);
    assert.equal((await res.json()).fsync, 'off');
  });

  test('no token: 401', async () => {
    assert.equal((await call('/notes')).status, 401);
  });

  test("another user's note: 404 to read, 404 to delete, and it survives", async () => {
    const created = await call('/notes', 'alice-token', {
      method: 'POST',
      body: JSON.stringify({ body: 'alice only' }),
    });
    assert.equal(created.status, 201);
    const { id } = await created.json();

    assert.equal((await call(`/notes/${id}`, 'bob-token')).status, 404);
    assert.equal((await call(`/notes/${id}`, 'bob-token', { method: 'DELETE' })).status, 404);
    assert.equal((await call(`/notes/${id}`, 'alice-token')).status, 200);
  });

  test("a list shows only the caller's notes", async () => {
    await call('/notes', 'bob-token', {
      method: 'POST',
      body: JSON.stringify({ body: 'bob only' }),
    });
    const bobs = await (await call('/notes', 'bob-token')).json();
    assert.ok(bobs.length > 0);
    assert.ok(bobs.every((n: { body: string }) => n.body !== 'alice only'));
  });
  // #endregion
}
