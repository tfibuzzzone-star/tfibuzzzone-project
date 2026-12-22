import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { createAccountApi } from '../account-api.js';

const film = 'big-buck-bunny';
let server;
let url;

before(async () => {
  const handleApi = createAccountApi(':memory:');
  server = createServer((request, response) => handleApi(request, response, request.url));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
});

function request(path, { body, method, cookie } = {}) {
  return fetch(url + '/api/' + path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test('account saves stay private and older progress cannot replace newer progress', async () => {
  const email = 'movie-fan@example.test';
  const password = 'test-password-2026';
  const now = Date.now();
  const register = await request('auth', { body: {
    email, password, mode: 'register',
    guest: { list: [film], progress: { [film]: { currentTime: 12, duration: 634, updatedAt: now } } },
  } });
  assert.equal(register.status, 200);
  const cookie = register.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await register.json()).state.list, [film]);
  const guest = await request('session');
  assert.deepEqual((await guest.json()).state.list, []);

  for (const [currentTime, updatedAt] of [[46, now + 5], [25, now + 1]]) {
    const save = await request('state', { cookie, method: 'PUT', body: {
      kind: 'progress', slug: film, progress: { currentTime, duration: 634, updatedAt },
    } });
    assert.equal(save.status, 200);
  }

  const signIn = await request('auth', { body: { email, password, mode: 'signin' } });
  assert.equal(signIn.status, 200);
  assert.equal((await signIn.json()).state.progress[film].currentTime, 46);

  const signOut = await request('signout', { cookie, body: {} });
  assert.equal(signOut.status, 200);
  const invalidated = await request('state', { method: 'PUT', cookie, body: { kind: 'list', slug: film, saved: false } });
  assert.equal(invalidated.status, 401);
});

test('language opt-in accepts only supported languages and is safe to retry', async () => {
  const email = 'telugu@example.test';
  for (const language of ['telugu', 'telugu', 'unsupported']) {
    const response = await request('language-alerts', { body: { email, language } });
    assert.equal(response.status, language === 'unsupported' ? 400 : 200);
  }
});
