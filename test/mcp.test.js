'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const project = require('../src/project');
const adb = require('../src/adb');
const { createMcpHandler, toolDefs } = require('../src/mcp');

test('mcp: expone herramientas de builds, dispositivos, instalación y diagnóstico', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-mcp-'));
  const root = path.join(base, 'MiApp');
  fs.mkdirSync(root, { recursive: true });
  const apkPath = path.join(root, 'Demo-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apkPath, 'apk-demo');
  project.initManifest(root, {
    id: 'miapp',
    name: 'Mi App',
    packages: ['com.ejemplo.miapp'],
  });
  const info = project.projectInfo(root);
  project.ensureStateDir(root);
  const ctx = {
    dataDir: info.stateDir,
    configDir: path.join(base, 'config'),
    project: info,
    legacy: false,
    serverProjects: [info],
    json: false,
  };
  const handler = createMcpHandler(ctx);
  const originalListDevices = adb.listDevices;
  const originalRequireDevice = adb.requireDevice;
  const originalGetDeviceInfo = adb.getDeviceInfo;
  const originalInstall = adb.install;
  try {
    let response = await handler.handle({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05' },
    });
    assert.equal(response.result.serverInfo.name, 'pocketdeploy');
    response = await handler.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const names = response.result.tools.map((tool) => tool.name);
    assert.equal(response.result.tools.length, toolDefs.length);
    for (const name of [
      'register_build',
      'list_builds',
      'install_build',
      'launch',
      'screenshot',
      'logcat',
      'doctor',
      'qr',
    ]) {
      assert.ok(names.includes(name), `falta ${name}`);
    }

    const call = async (id, name, args = {}) => {
      const result = await handler.handle({
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: { name, arguments: args },
      });
      return { ...result.result, data: JSON.parse(result.result.content[0].text) };
    };

    let callResult = await call(3, 'register_build', {
      apkPath,
      notes: 'mcp build',
      package: 'com.ejemplo.miapp',
    });
    assert.equal(callResult.isError, false);
    assert.equal(callResult.data.created, true);
    const build = callResult.data.build;
    assert.equal(build.package, 'com.ejemplo.miapp');
    assert.equal(build.versionCode, 10);

    callResult = await call(4, 'list_builds', { package: 'com.ejemplo.miapp' });
    assert.equal(callResult.data.length, 1);
    callResult = await call(5, 'get_build', { buildId: build.id });
    assert.equal(callResult.data.id, build.id);
    callResult = await call(6, 'latest_build', {});
    assert.equal(callResult.data.id, build.id);
    callResult = await call(7, 'get_project');
    assert.equal(callResult.data.project.id, 'miapp');

    adb.listDevices = () => [{ serial: 's1', state: 'device', model: 'Demo' }];
    adb.requireDevice = (serial) => ({ serial: serial || 's1', state: 'device', model: 'Demo' });
    adb.getDeviceInfo = (serial, packageName) => ({
      serial,
      state: 'device',
      model: 'Demo',
      abi: 'arm64-v8a',
      app: packageName ? { package: packageName, versionCode: 9, versionName: '9' } : null,
    });
    callResult = await call(8, 'list_devices', {});
    assert.equal(callResult.data[0].serial, 's1');
    assert.equal(callResult.data[0].app.package, 'com.ejemplo.miapp');

    callResult = await call(9, 'install_build', {
      buildId: build.id,
      serial: 's1',
      dryRun: true,
    });
    assert.equal(callResult.isError, false);
    assert.equal(callResult.data.dryRun, true);

    adb.install = async (serial, pathArg, options) => {
      assert.equal(serial, 's1');
      assert.equal(options.build.id, build.id);
      return {
        ok: false,
        userRestricted: true,
        output: 'Failure [INSTALL_FAILED_USER_RESTRICTED]',
        code: 1,
      };
    };
    callResult = await call(10, 'install_build', { buildId: build.id, serial: 's1' });
    assert.equal(callResult.isError, true);
    assert.equal(callResult.data.error.code, 'INSTALL_FAILED');
    assert.equal(callResult.data.data.diagnosis.code, 'MIUI_USER_RESTRICTED');

    callResult = await call(11, 'nope');
    assert.equal(callResult.isError, true);
    assert.equal(callResult.data.error.code, 'NOT_FOUND');
  } finally {
    adb.listDevices = originalListDevices;
    adb.requireDevice = originalRequireDevice;
    adb.getDeviceInfo = originalGetDeviceInfo;
    adb.install = originalInstall;
    fs.rmSync(base, { recursive: true, force: true });
  }
});
