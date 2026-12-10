'use strict';

const adb = require('./adb');
const { abiCompatible } = require('./apk');

const checkInstall = (serial, build) => {
  const info = adb.getDeviceInfo(serial, build.package);
  const checks = [];

  checks.push(
    build.package
      ? { id: 'package', status: 'ok', label: 'Paquete', detail: build.package }
      : {
          id: 'package',
          status: 'fail',
          label: 'Paquete',
          detail: 'El build no tiene paquete; registra con aapt o --package.',
        }
  );

  checks.push(
    abiCompatible(info.abi, build)
      ? { id: 'abi', status: 'ok', label: 'ABI', detail: `${build.abi} ↔ ${info.abi}` }
      : {
          id: 'abi',
          status: 'fail',
          label: 'ABI',
          detail: `${build.abi} no es compatible con ${info.abi}`,
          recommendation: 'Usa el APK de la ABI correcta.',
        }
  );

  if (build.versionCode !== null && info.app?.versionCode) {
    checks.push(
      build.versionCode > info.app.versionCode
        ? {
            id: 'version',
            status: 'ok',
            label: 'Versión',
            detail: `vc${build.versionCode} > vc${info.app.versionCode}`,
          }
        : {
            id: 'version',
            status: 'warn',
            label: 'Versión',
            detail: `vc${build.versionCode} no es mayor que vc${info.app.versionCode}`,
            recommendation: 'Compila con un versionCode mayor o usa --force.',
          }
    );
  }

  return { info, checks };
};

const blockingChecks = (checks) => checks.filter((check) => check.status === 'fail');

module.exports = {
  checkInstall,
  blockingChecks,
};
