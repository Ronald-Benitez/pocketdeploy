'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parseFilename,
  parseBadging,
  parseApksigner,
  abiCompatible,
} = require('../src/apk');

test('parseFilename extrae versión, versionCode y ABI', () => {
  const result = parseFilename('PocketTool-4.1.0-vc84-arm64-v8a.apk');
  assert.equal(result.versionCode, 84);
  assert.equal(result.versionName, '4.1.0');
  assert.equal(result.abi, 'arm64-v8a');
  assert.deepEqual(result.abis, ['arm64-v8a']);
});

test('parseFilename tolera sufijos debug y ausencia de versión', () => {
  const result = parseFilename('app-vc81-x86_64-debug.apk');
  assert.equal(result.versionCode, 81);
  assert.equal(result.versionName, null);
  assert.equal(result.abi, 'x86_64');
});

test('parseBadging lee paquete, versiones, ABI y SDK', () => {
  const output = [
    "package: name='com.empanada.PoketTool' versionCode='84' versionName='10'",
    "sdkVersion:'24'",
    "targetSdkVersion:'36'",
    "application-label:'PoketTool'",
    "native-code: 'arm64-v8a'",
  ].join('\n');
  const result = parseBadging(output);
  assert.equal(result.package, 'com.empanada.PoketTool');
  assert.equal(result.versionCode, 84);
  assert.equal(result.versionName, '10');
  assert.deepEqual(result.abis, ['arm64-v8a']);
  assert.equal(result.label, 'PoketTool');
  assert.equal(result.sdkVersion, 24);
  assert.equal(result.targetSdkVersion, 36);
});

test('parseBadging admite varias ABIs', () => {
  const output = "package: name='com.test'\nversionCode='1'\nnative-code: 'arm64-v8a' 'armeabi-v7a'\n";
  const result = parseBadging(output);
  assert.deepEqual(result.abis, ['arm64-v8a', 'armeabi-v7a']);
});

test('parseApksigner extrae la huella SHA-256', () => {
  const output = 'Signer #1 certificate SHA-256 digest: abc123def456';
  assert.equal(parseApksigner(output), 'abc123def456');
});

test('abiCompatible acepta universal, lista y coincidencia exacta', () => {
  assert.equal(abiCompatible('arm64-v8a', { abi: 'universal', abis: [] }), true);
  assert.equal(
    abiCompatible('arm64-v8a', { abi: 'arm64-v8a', abis: ['arm64-v8a'] }),
    true
  );
  assert.equal(
    abiCompatible('arm64-v8a', { abi: 'unknown', abis: ['x86_64'] }),
    true
  );
  assert.equal(
    abiCompatible('arm64-v8a', { abi: 'x86_64', abis: ['x86_64'] }),
    false
  );
});
