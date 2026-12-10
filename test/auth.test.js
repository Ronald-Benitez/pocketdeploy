'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const auth = require('../src/auth');

const request = (headers = {}) => ({ headers });

test('auth: parsea cookies', () => {
  assert.deepEqual(auth.parseCookies('a=1; b=2'), { a: '1', b: '2' });
  assert.deepEqual(auth.parseCookies(''), {});
});

test('auth: comparación segura', () => {
  assert.equal(auth.safeEqual('abc', 'abc'), true);
  assert.equal(auth.safeEqual('abc', 'abd'), false);
  assert.equal(auth.safeEqual('abc', 'abcd'), false);
  assert.equal(auth.safeEqual(null, 'abc'), false);
});

test('auth: acepta query, bearer y cookie', () => {
  assert.equal(
    auth.isAuthorized(request(), new URL('http://x/?t=token'), 'token'),
    true
  );
  assert.equal(
    auth.isAuthorized(
      request({ authorization: 'Bearer token' }),
      new URL('http://x/'),
      'token'
    ),
    true
  );
  assert.equal(
    auth.isAuthorized(
      request({ cookie: 'pd_token=token' }),
      new URL('http://x/'),
      'token'
    ),
    true
  );
  assert.equal(
    auth.isAuthorized(request(), new URL('http://x/'), 'token'),
    false
  );
});

test('auth: cookie HttpOnly', () => {
  const header = auth.cookieHeader('token');
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Lax/);
  assert.match(header, /pd_token=token/);
});
