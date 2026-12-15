'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const adb = require('../src/adb');

test('adb: parsea dispositivos y propiedades', () => {
  const output = [
    'List of devices attached',
    'e6194ac1               device usb:1-1 product:vayu model:M2102J20SG device:vayu transport_id:4',
    'emulator-5554          offline',
  ].join('\n');
  const devices = adb.parseDevices(output);
  assert.equal(devices.length, 2);
  assert.equal(devices[0].serial, 'e6194ac1');
  assert.equal(devices[0].state, 'device');
  assert.equal(devices[0].model, 'M2102J20SG');
  assert.equal(devices[0].transportId, '4');
  assert.equal(devices[1].state, 'offline');
});

test('adb: parsea dumpsys package', () => {
  const output = [
    'Packages:',
    '  Package [com.empanada.PoketTool] (abc):',
    '    versionCode=83 minSdk=24 targetSdk=36',
    '    versionName=10',
    '    firstInstallTime=2026-12-09 17:51:42',
    '    lastUpdateTime=2026-12-09 17:51:42',
  ].join('\n');
  const info = adb.parseDumpsysPackage(output, 'com.empanada.PoketTool');
  assert.equal(info.package, 'com.empanada.PoketTool');
  assert.equal(info.versionCode, 83);
  assert.equal(info.versionName, '10');
  assert.equal(adb.parseDumpsysPackage('Unable to find package', 'x'), null);
});

test('adb: distingue éxito y restricciones de MIUI', () => {
  assert.equal(adb.parseInstallOutput('Success', '').ok, true);
  const restricted = adb.parseInstallOutput(
    'Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]',
    ''
  );
  assert.equal(restricted.ok, false);
  assert.equal(restricted.userRestricted, true);
  const signature = adb.parseInstallOutput(
    'Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package signatures do not match]',
    ''
  );
  assert.equal(signature.signatureMismatch, true);
});

test('adb: encuentra el botón de instalación en la UI', () => {
  const xml = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]">
    <node index="1" text="Instalar" class="android.widget.Button" clickable="true" bounds="[540,1200][900,1300]" />
    <node index="2" text="Cancelar" class="android.widget.Button" clickable="true" bounds="[100,1200][400,1300]" />
  </node>
</hierarchy>`;
  const nodes = adb.parseUiNodes(xml);
  assert.equal(nodes.length, 2);
  const button = adb.findInstallButton(nodes);
  assert.equal(button.text, 'Instalar');
  assert.deepEqual(button.bounds, { left: 540, top: 1200, right: 900, bottom: 1300 });
});

test('adb: no confunde cancelar con instalar', () => {
  const xml = `<hierarchy><node text="Cancelar" bounds="[0,0][10,10]" /><node text="Denegar" bounds="[0,0][10,10]" /></hierarchy>`;
  assert.equal(adb.findInstallButton(adb.parseUiNodes(xml)), null);
});

test('adb: parsea versión, estado de pantalla y bloqueo', () => {
  assert.equal(
    adb.parseAdbVersion('Android Debug Bridge version 1.0.41\nVersion 35.0.2-123'),
    '1.0.41'
  );
  assert.equal(adb.parseAdbVersion('sin versión'), null);
  const power = adb.parsePowerState('mWakefulness=Awake\nDisplay Power: null');
  assert.equal(power.awake, true);
  assert.equal(power.wakefulness, 'Awake');
  assert.equal(adb.parsePowerState('mWakefulness=Asleep').awake, false);
  const lock = adb.parseLockState('mShowingLockscreen=false mDreamingLockscreen=false');
  assert.equal(lock.locked, false);
  assert.equal(adb.parseLockState('mShowingLockscreen=true mDreamingLockscreen=false').locked, true);
  assert.equal(adb.parseLockState('mKeyguardShowing=true').locked, true);
  assert.equal(adb.parseLockState('nada'), null);
});

test('adb: diagnostica fallos de instalación y verifica versión', () => {
  assert.equal(adb.diagnoseInstallResult({ ok: true }), null);
  const restricted = adb.diagnoseInstallResult({
    ok: false,
    userRestricted: true,
    output: 'Failure [INSTALL_FAILED_USER_RESTRICTED]',
  });
  assert.equal(restricted.code, 'MIUI_USER_RESTRICTED');
  assert.ok(restricted.steps.length >= 3);
  assert.match(restricted.recommendation, /Instalar vía USB/i);

  const signature = adb.diagnoseInstallResult({
    ok: false,
    signatureMismatch: true,
    output: 'signatures do not match',
  });
  assert.equal(signature.code, 'SIGNATURE_MISMATCH');
  assert.match(signature.recommendation, /firma/i);

  assert.equal(
    adb.diagnoseInstallResult({ ok: false, downgrade: true, output: 'downgrade' }).code,
    'VERSION_DOWNGRADE'
  );
  assert.equal(
    adb.diagnoseInstallResult({ ok: false, insufficientStorage: true, output: 'space' }).code,
    'INSUFFICIENT_STORAGE'
  );
  assert.equal(
    adb.diagnoseInstallResult({ ok: false, timedOut: true, output: '' }).code,
    'INSTALL_TIMEOUT'
  );
  assert.equal(
    adb.diagnoseInstallResult({ ok: false, output: 'raro' }).code,
    'INSTALL_FAILED'
  );

  const build = { package: 'com.demo', versionCode: 12 };
  assert.deepEqual(adb.verifyBuildAgainstInfo(build, { package: 'com.demo', versionCode: 12, versionName: '2' }), {
    verified: true,
    installed: true,
    reason: 'ok',
    versionCode: 12,
    expectedVersionCode: 12,
    versionName: '2',
  });
  assert.equal(
    adb.verifyBuildAgainstInfo(build, { package: 'com.demo', versionCode: 11 }).reason,
    'version_mismatch'
  );
  assert.equal(adb.verifyBuildAgainstInfo(build, null).reason, 'package_not_found');
  assert.equal(adb.verifyBuildAgainstInfo({ package: null }, {}), null);
});
