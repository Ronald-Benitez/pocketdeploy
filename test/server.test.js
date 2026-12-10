'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const registry = require('../src/registry');
const { startServer } = require('../src/server');

test('servidor: salud, token, builds, QR, descarga y cookies', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-server-'));
  const apk = path.join(dataDir, 'Demo-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk!');

  registry.addBuild(
    dataDir,
    {
      path: apk,
      filename: path.basename(apk),
      size: 4,
      sha256: 'a'.repeat(64),
      package: 'com.demo',
      label: 'Demo',
      versionName: '1.0.0',
      versionCode: 10,
      abi: 'arm64-v8a',
      abis: ['arm64-v8a'],
      signature: null,
      metadataSource: 'filename',
      warnings: [],
    },
    { notes: 'demo' }
  );

  const config = {
    schema: 1,
    port: 0,
    host: '127.0.0.1',
    token: 'test-token',
    defaultChannel: 'dev',
    lastPackage: null,
    lastSerial: null,
  };

  const { server } = startServer({
    dataDir,
    config,
    logger: { log() {} },
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const port = server.address().port;
  config.port = port;
  const base = `http://127.0.0.1:${port}`;

  try {
    let response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);

    response = await fetch(`${base}/api/config`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).version, '0.1.0');

    response = await fetch(`${base}/api/builds`);
    assert.equal(response.status, 401);

    response = await fetch(`${base}/api/builds?t=test-token`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.data.length, 1);
    assert.equal(payload.data[0].id, 'aaaaaaaa');

    response = await fetch(`${base}/qr/aaaaaaaa.svg?t=test-token`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
    assert.match(await response.text(), /^<svg/);

    response = await fetch(`${base}/apk/aaaaaaaa?t=test-token`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.equal(await response.text(), 'apk!');

    response = await fetch(`${base}/`);
    assert.equal(response.status, 401);

    response = await fetch(`${base}/?t=test-token`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.match(response.headers.get('set-cookie') || '', /pd_token=test-token/);

    response = await fetch(`${base}/styles.css`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/css/);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
