import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createStagingClient, StagingResponseError } from '../src/staging.ts';

const showId = 'ruby-v1';
const pairing = '6-' + 'a'.repeat(64);
const holdKey = 'b'.repeat(64);
const nextHoldKey = 'c'.repeat(64);
const snapshot = {
  showId, price: 180, serverNow: 1796424000, unavailable: ['B2'], attempt: null, nextHoldKey,
};

test('a refresh reads the same key and a retry preserves its seat group', async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const client = createStagingClient(pairing, 'reviewer', 'test-password', async (url, init) => {
    requests.push({ url, init });
    if (requests.length === 1) throw new TypeError('simulated lost response');
    return new Response(JSON.stringify(snapshot));
  });
  const hold = { action: 'hold', seats: ['B5', 'B6', 'B7', 'B8'] } as const;
  const initial = { ...hold, seats: [...hold.seats] };

  await assert.rejects(client(showId, holdKey, initial), /Refresh availability before retrying/);
  assert.equal((await client(showId, holdKey)).attempt, null);
  await client(showId, holdKey, initial);

  assert.deepEqual(requests.map(({ init }) => init.method), ['POST', 'GET', 'POST']);
  assert.equal(requests[2].init.body, requests[0].init.body);
  for (const { url, init } of requests) {
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, 'https://staging.tfibuzzzone.com');
    assert.equal(endpoint.searchParams.get('rest_route'), '/tbz/v1/mobile/drafts/6/shows/ruby-v1');
    assert.equal(new Headers(init.headers).get('X-TBZ-Hold'), holdKey);
    assert.equal(init.redirect, 'error');
    assert(!url.includes('test-password'));
  }
});

test('requests distinguish a definitive HTTP rejection from an uncertain network failure', async () => {
  const conflict = createStagingClient(pairing, 'reviewer', 'test-password', async () =>
    new Response(JSON.stringify({ message: 'Seat is unavailable.' }), { status: 409 }));
  await assert.rejects(conflict(showId, holdKey, { action: 'hold', seats: ['B2'] }), (error) =>
    error instanceof StagingResponseError && error.status === 409 && error.message === 'Seat is unavailable.');

  const denied = createStagingClient(pairing, 'reviewer', 'test-password', async () =>
    new Response('Unauthorized', { status: 401 }));
  await assert.rejects(denied(showId), (error) =>
    error instanceof StagingResponseError && error.status === 401 && /browser login/.test(error.message));
});

test('a status refresh rejects data for the wrong show and accepts a confirmed attempt', async () => {
  const wrongShow = createStagingClient(pairing, 'reviewer', 'test-password', async () =>
    new Response(JSON.stringify({ ...snapshot, showId: 'amber-v1' })));
  await assert.rejects(wrongShow(showId), /unexpected booking response/);

  const reference = 'TBZ-DEMO-' + 'A'.repeat(20);
  const confirmed = createStagingClient(pairing, 'reviewer', 'test-password', async () =>
    new Response(JSON.stringify({
      ...snapshot, attempt: { state: 'confirmed', seats: ['B5'], expiresAt: 1796424300, reference },
    })));
  assert.equal((await confirmed(showId, holdKey)).attempt?.reference, reference);
});
