'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const registry = require('../src/registry');

const makeTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pocketdeploy-registry-'));

const metadata = (overrides = {}) => ({
  path: overrides.path,
  filename: path.basename(overrides.path),
  size: fs.statSync(overrides.path).size,
  sha256: 'a'.repeat(64),
  package: 'com.test.app',
  label: 'Test',
  versionName: '1.0.0',
  versionCode: 10,
  abi: 'arm64-v8a',
  abis: ['arm64-v8a'],
  signature: null,
  metadataSource: 'filename',
  warnings: [],
  ...overrides,
});

test('registro: alta, deduplicación y consulta', () => {
  const dataDir = makeTempDir();
  const apk = path.join(dataDir, 'Test-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk');

  try {
    const first = registry.addBuild(dataDir, metadata({ path: apk }), {
      notes: 'primera',
      channel: 'dev',
    });
    assert.equal(first.created, true);
    assert.equal(first.build.id, 'aaaaaaaa');

    const second = registry.addBuild(dataDir, metadata({ path: apk }), {
      notes: 'actualizada',
    });
    assert.equal(second.created, false);
    assert.equal(second.build.notes, 'actualizada');
    assert.equal(registry.listBuilds(dataDir).length, 1);

    const found = registry.findBuild(dataDir, { id: 'aaaa' });
    assert.equal(found.id, 'aaaaaaaa');
    assert.equal(registry.latestBuild(dataDir).id, 'aaaaaaaa');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('registro: recuerda el último paquete por dispositivo', () => {
  const dataDir = makeTempDir();
  const config = { lastPackage: null, lastSerial: null, lastPackages: {} };

  try {
    registry.updateConfigAfterInstall(dataDir, config, 'device-a', 'com.uno');
    registry.updateConfigAfterInstall(dataDir, config, 'device-b', 'com.dos');
    registry.updateConfigAfterInstall(dataDir, config, 'device-a', 'com.tres');

    const stored = require('../src/config').loadConfig(dataDir);
    assert.equal(stored.lastPackage, 'com.tres');
    assert.equal(stored.lastPackages['device-a'], 'com.tres');
    assert.equal(stored.lastPackages['device-b'], 'com.dos');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('registro: filtros por ABI y paquete', () => {
  const dataDir = makeTempDir();
  const arm = path.join(dataDir, 'Test-1.0.0-vc10-arm64-v8a.apk');
  const x86 = path.join(dataDir, 'Test-1.0.1-vc11-x86_64.apk');
  fs.writeFileSync(arm, 'apk');
  fs.writeFileSync(x86, 'apk');

  try {
    registry.addBuild(dataDir, metadata({ path: arm }));
    registry.addBuild(
      dataDir,
      metadata({
        path: x86,
        sha256: 'b'.repeat(64),
        versionCode: 11,
        versionName: '1.0.1',
        abi: 'x86_64',
        abis: ['x86_64'],
      })
    );

    assert.equal(registry.listBuilds(dataDir, { abi: 'arm64-v8a' }).length, 1);
    assert.equal(registry.listBuilds(dataDir, { abi: 'x86_64' }).length, 1);
    assert.equal(registry.listBuilds(dataDir, { package: 'com.test.app' }).length, 2);
    assert.equal(registry.listBuilds(dataDir, { package: 'otro' }).length, 0);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('registro: prune pide confirmación y luego elimina', () => {
  const dataDir = makeTempDir();
  const apk = path.join(dataDir, 'Test-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk');

  try {
    registry.addBuild(dataDir, metadata({ path: apk }));
    fs.rmSync(apk);

    const pending = registry.pruneBuilds(dataDir, {});
    assert.equal(pending.requiresForce, true);
    assert.equal(pending.missing.length, 1);

    const forced = registry.pruneBuilds(dataDir, { force: true });
    assert.equal(forced.removed.length, 1);
    assert.equal(registry.listBuilds(dataDir).length, 0);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('registro: --copy guarda una copia estable', () => {
  const dataDir = makeTempDir();
  const apk = path.join(dataDir, 'Test-1.0.0-vc10-arm64-v8a.apk');
  fs.writeFileSync(apk, 'apk');

  try {
    const result = registry.addBuild(dataDir, metadata({ path: apk }), { copy: true });
    assert.notEqual(result.build.path, apk);
    assert.equal(fs.existsSync(result.build.path), true);
    assert.equal(result.build.path, path.join(dataDir, 'apks', `${'a'.repeat(64)}.apk`));
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
