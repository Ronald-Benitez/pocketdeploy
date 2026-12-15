'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const registry = require('../src/registry');
const state = require('../src/state');
const adb = require('../src/adb');
const { startServer } = require('../src/server');

test('servidor: resuelve el paquete por dispositivo en multi-proyecto', async () => {
  const dataA = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-a-'));
  const dataB = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-b-'));
  state.recordInstall(dataA, 'device-a', 'com.uno');
  state.recordInstall(dataB, 'device-b', 'com.dos');
  const apk = path.join(dataA, 'Demo-1.0.0-vc1-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk-demo');
  const config = {
    schema: 1,
    port: 0,
    host: '127.0.0.1',
    token: 'test-token',
    defaultChannel: 'dev',
  };

  const originalListDevices = adb.listDevices;
  const originalGetDeviceInfo = adb.getDeviceInfo;
  const originalLaunch = adb.launch;
  const launched = [];
  adb.listDevices = () => [
    { serial: 'device-a', state: 'device' },
    { serial: 'device-b', state: 'device' },
  ];
  adb.getDeviceInfo = (serial, packageName) => ({
    serial,
    abi: 'arm64-v8a',
    app: packageName ? { package: packageName } : null,
  });
  adb.launch = (serial, packageName) => {
    launched.push({ serial, packageName });
    return { ok: true };
  };

  const { server } = startServer({
    projects: [
      { id: 'uno', name: 'Uno', root: dataA, stateDir: dataA },
      { id: 'dos', name: 'Dos', root: dataB, stateDir: dataB },
    ],
    config,
    logger: { log() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    let response = await fetch(`${base}/api/projects?t=test-token`);
    assert.equal(response.status, 200);
    const projects = (await response.json()).data;
    assert.deepEqual(projects.map((entry) => entry.id), ['uno', 'dos']);

    response = await fetch(`${base}/api/projects/uno/builds?t=test-token`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, []);

    response = await fetch(`${base}/api/projects/uno/builds?t=test-token`, {
      method: 'POST',
      body: JSON.stringify({ path: apk, package: 'com.uno' }),
    });
    assert.equal(response.status, 201);
    const added = (await response.json()).data;
    assert.equal(added.projectId, 'uno');

    response = await fetch(`${base}/api/projects/uno/builds?t=test-token`);
    assert.equal((await response.json()).data.length, 1);
    response = await fetch(`${base}/api/projects/dos/builds?t=test-token`);
    assert.equal((await response.json()).data.length, 0);

    response = await fetch(`${base}/api/projects/uno?t=test-token`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.id, 'uno');

    response = await fetch(`${base}/api/projects/uno/devices?t=test-token`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.length, 2);

    response = await fetch(`${base}/api/devices?t=test-token&project=uno`);
    assert.equal(response.status, 200);
    let devices = (await response.json()).data;
    assert.equal(devices.find((d) => d.serial === 'device-a').app.package, 'com.uno');
    assert.equal(
      devices.find((d) => d.serial === 'device-b').app.package,
      'com.uno',
      'sin paquete propio usa el último del proyecto'
    );

    response = await fetch(`${base}/api/devices?t=test-token&project=dos`);
    devices = (await response.json()).data;
    assert.equal(devices.find((d) => d.serial === 'device-b').app.package, 'com.dos');

    response = await fetch(`${base}/api/devices?t=test-token&project=uno&package=com.forzado`);
    devices = (await response.json()).data;
    assert.equal(devices[0].app.package, 'com.forzado');
    assert.equal(devices[1].app.package, 'com.forzado');

    response = await fetch(`${base}/api/devices/device-a/launch?t=test-token&project=uno`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 200);
    assert.equal(launched.at(-1).packageName, 'com.uno');

    response = await fetch(`${base}/api/devices/device-b/launch?t=test-token`, {
      method: 'POST',
      body: JSON.stringify({ project: 'dos' }),
    });
    assert.equal(response.status, 200);
    assert.equal(launched.at(-1).packageName, 'com.dos');

    response = await fetch(`${base}/api/devices/device-b/launch?t=test-token`, {
      method: 'POST',
      body: JSON.stringify({ project: 'dos', package: 'com.elegido' }),
    });
    assert.equal(response.status, 200);
    assert.equal(launched.at(-1).packageName, 'com.elegido');
  } finally {
    adb.listDevices = originalListDevices;
    adb.getDeviceInfo = originalGetDeviceInfo;
    adb.launch = originalLaunch;
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataA, { recursive: true, force: true });
    fs.rmSync(dataB, { recursive: true, force: true });
  }
});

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

test('servidor: la instalación fallida devuelve diagnóstico MIUI accionable', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-diag-'));
  const apk = path.join(dataDir, 'Demo-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk!');
  registry.addBuild(
    dataDir,
    {
      path: apk,
      filename: path.basename(apk),
      size: 4,
      sha256: 'b'.repeat(64),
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
    {}
  );
  const config = {
    schema: 1,
    port: 0,
    host: '127.0.0.1',
    token: 'test-token',
    defaultChannel: 'dev',
  };
  const originalGetDeviceInfo = adb.getDeviceInfo;
  const originalInstall = adb.install;
  let installArgs = null;
  adb.getDeviceInfo = () => ({ serial: 'serial-1', abi: 'arm64-v8a', app: null });
  adb.install = async (serial, apkPath, options) => {
    installArgs = { serial, apkPath, options };
    return {
      ok: false,
      userRestricted: true,
      output: 'Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]',
      code: 1,
    };
  };
  const { server } = startServer({ dataDir, config, logger: { log() {} } });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(`${base}/api/devices/serial-1/install?t=test-token`, {
      method: 'POST',
      body: JSON.stringify({ buildId: registry.listBuilds(dataDir)[0].id }),
    });
    assert.equal(response.status, 500);
    const payload = await response.json();
    assert.equal(payload.ok, false);
    assert.equal(payload.data.diagnosis.code, 'MIUI_USER_RESTRICTED');
    assert.match(payload.data.diagnosis.recommendation, /Instalar vía USB/i);
    assert.equal(installArgs.serial, 'serial-1');
    assert.equal(installArgs.options.build.package, 'com.demo');
  } finally {
    adb.getDeviceInfo = originalGetDeviceInfo;
    adb.install = originalInstall;
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('servidor: sirve PWA móvil sin token y sin cachear API/APK', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-pwa-'));
  const config = {
    schema: 1,
    port: 0,
    host: '127.0.0.1',
    token: 'test-token',
    defaultChannel: 'dev',
  };
  const { server } = startServer({ dataDir, config, logger: { log() {} } });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    let response = await fetch(`${base}/manifest.webmanifest`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /manifest\+json/);
    const manifest = await response.json();
    assert.equal(manifest.start_url, '/m');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.icons.length, 3);

    response = await fetch(`${base}/sw.js`);
    assert.equal(response.status, 200);
    const sw = await response.text();
    assert.match(sw, /STATIC_ASSETS/);
    assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)/);
    assert.match(sw, /url\.pathname\.startsWith\('\/apk\/'\)/);

    response = await fetch(`${base}/offline.html`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Sin conexión/);

    response = await fetch(`${base}/icons/icon-192.png`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');

    response = await fetch(`${base}/m?t=test-token`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/m');
    const cookie = response.headers.get('set-cookie').split(';')[0];
    response = await fetch(`${base}/m`, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /rel="manifest"/);
    assert.match(html, /id="install-pwa"/);

    response = await fetch(`${base}/mobile.js`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /serviceWorker\.register\('\/sw\.js'/);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
