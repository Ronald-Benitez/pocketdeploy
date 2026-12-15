'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const {
  PocketDeployError,
  commandExists,
  ensureDir,
  run,
  runBuffer,
  sleep,
  safeFilePart,
} = require('./util');
const { abiCompatible } = require('./apk');

const ADB = process.env.ADB || 'adb';

const adbAvailable = () => commandExists(ADB);

const adb = (args, options = {}) =>
  run(ADB, options.serial ? ['-s', options.serial, ...args] : args, {
    timeout: options.timeout ?? 30_000,
    maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024,
  });

const parseAdbVersion = (output) => {
  const match = String(output || '').match(/Android Debug Bridge version\s+([^\s]+)/i);
  return match ? match[1] : null;
};

const adbVersion = () => {
  const result = adb(['version'], { timeout: 10_000 });
  return result.ok ? parseAdbVersion(`${result.stdout}\n${result.stderr}`) : null;
};

const parsePowerState = (output) => {
  const match = String(output || '').match(/mWakefulness=(\w+)/);
  if (!match) return null;
  return { wakefulness: match[1], awake: match[1] === 'Awake' };
};

const parseLockState = (output) => {
  const text = String(output || '');
  const read = (key) => {
    const match = text.match(new RegExp(`${key}=(true|false)`));
    return match ? match[1] === 'true' : null;
  };
  const showing = read('mShowingLockscreen');
  const dreaming = read('mDreamingLockscreen');
  const keyguard = read('mKeyguardShowing') ?? read('isStatusBarKeyguard');
  if (showing === null && dreaming === null && keyguard === null) return null;
  return {
    locked: Boolean(showing) || Boolean(dreaming) || Boolean(keyguard),
    showingLockscreen: showing,
    dreamingLockscreen: dreaming,
    keyguard,
  };
};

const getScreenState = (serial) => {
  const power = adb(['shell', 'dumpsys', 'power'], { serial, timeout: 10_000 });
  const wake = power.ok ? parsePowerState(power.stdout) : null;
  const windowDump = adb(['shell', 'dumpsys', 'window'], { serial, timeout: 10_000 });
  const lock = windowDump.ok ? parseLockState(windowDump.stdout) : null;
  if (!wake && !lock) return null;
  return {
    awake: wake ? wake.awake : null,
    wakefulness: wake ? wake.wakefulness : null,
    locked: lock ? lock.locked : null,
  };
};

const parseDevices = (output) => {
  const lines = String(output || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('List of devices'));

  return lines.map((line) => {
    const [serial, state, ...rest] = line.split(/\s+/);
    const props = {};
    for (const part of rest) {
      const separator = part.indexOf(':');
      if (separator === -1) continue;
      props[part.slice(0, separator)] = part.slice(separator + 1);
    }
    return {
      serial,
      state,
      model: props.model || null,
      device: props.device || null,
      product: props.product || null,
      transportId: props.transport_id || null,
    };
  });
};

const listDevices = () => {
  if (!adbAvailable()) {
    throw new PocketDeployError(
      'ADB_NOT_FOUND',
      'adb no está en PATH. Instala el Android SDK platform-tools.',
      { exitCode: 2 }
    );
  }
  const result = adb(['devices', '-l']);
  if (!result.ok) {
    throw new PocketDeployError('ADB_FAILED', 'adb devices falló.', {
      detail: result.stderr.trim() || result.error?.message || 'error desconocido',
      exitCode: 2,
    });
  }
  return parseDevices(result.stdout);
};

const requireDevice = (serial) => {
  const devices = listDevices();
  if (serial) {
    const device = devices.find((entry) => entry.serial === serial);
    if (!device) {
      throw new PocketDeployError(
        'DEVICE_NOT_FOUND',
        `No se encontró el dispositivo ${serial}.`,
        { detail: devices.map((entry) => entry.serial).join(', ') || 'ninguno', exitCode: 2 }
      );
    }
    if (device.state !== 'device') {
      throw new PocketDeployError(
        'DEVICE_NOT_READY',
        `El dispositivo ${serial} está en estado ${device.state}.`,
        { exitCode: 2 }
      );
    }
    return device;
  }

  const ready = devices.filter((device) => device.state === 'device');
  if (ready.length === 0) {
    throw new PocketDeployError('NO_DEVICE', 'No hay dispositivos conectados.', {
      detail: devices.map((device) => `${device.serial} (${device.state})`).join(', ') || 'ninguno',
      exitCode: 2,
    });
  }
  if (ready.length > 1) {
    throw new PocketDeployError(
      'MULTIPLE_DEVICES',
      'Hay varios dispositivos conectados; usa --serial.',
      { detail: ready.map((device) => device.serial).join(', '), exitCode: 2 }
    );
  }
  return ready[0];
};

const getProp = (serial, prop) => {
  const result = adb(['shell', 'getprop', prop], { serial });
  return result.ok ? result.stdout.trim() : '';
};

const getSetting = (serial, namespace, key) => {
  const result = adb(['shell', 'settings', 'get', namespace, key], { serial });
  return result.ok ? result.stdout.trim() : '';
};

const parseDumpsysPackage = (output, packageName) => {
  if (!output || /Unable to find package/i.test(output)) return null;
  const versionCode = output.match(/versionCode=(\d+)/)?.[1];
  const versionName = output.match(/versionName=([^\s]+)/)?.[1];
  const firstInstall = output.match(/firstInstallTime=([^\n]+)/)?.[1]?.trim();
  const lastUpdate = output.match(/lastUpdateTime=([^\n]+)/)?.[1]?.trim();
  return {
    package: packageName,
    versionCode: versionCode ? Number(versionCode) : null,
    versionName: versionName || null,
    firstInstallTime: firstInstall || null,
    lastUpdateTime: lastUpdate || null,
  };
};

const getPackageInfo = (serial, packageName) => {
  if (!packageName) return null;
  const result = adb(['shell', 'dumpsys', 'package', packageName], { serial });
  if (!result.ok) return null;
  return parseDumpsysPackage(result.stdout, packageName);
};

const getDeviceInfo = (serial, packageName) => {
  const device = requireDevice(serial);
  const abi = getProp(serial, 'ro.product.cpu.abi');
  return {
    ...device,
    manufacturer: getProp(serial, 'ro.product.manufacturer'),
    model: device.model || getProp(serial, 'ro.product.model'),
    android: getProp(serial, 'ro.build.version.release'),
    sdk: getProp(serial, 'ro.build.version.sdk'),
    abi,
    miui: getProp(serial, 'ro.miui.ui.version.name'),
    app: getPackageInfo(serial, packageName),
  };
};

const parseInstallOutput = (stdout, stderr) => {
  const output = `${stdout}\n${stderr}`;
  return {
    ok: /Success/i.test(output),
    userRestricted: /INSTALL_FAILED_USER_RESTRICTED/i.test(output),
    alreadyExists: /INSTALL_FAILED_ALREADY_EXISTS/i.test(output),
    downgrade: /INSTALL_FAILED_VERSION_DOWNGRADE/i.test(output),
    signatureMismatch: /INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(output),
    insufficientStorage: /INSTALL_FAILED_INSUFFICIENT_STORAGE/i.test(output),
    timedOut: /timed out|timeout/i.test(output),
    output: output.trim(),
  };
};

const verifyBuildAgainstInfo = (build, info) => {
  if (!build?.package) return null;
  if (!info || info.package !== build.package) {
    return {
      verified: false,
      installed: false,
      reason: 'package_not_found',
      versionCode: null,
      expectedVersionCode: build.versionCode ?? null,
      versionName: null,
    };
  }
  const versionOk =
    build.versionCode === null ||
    build.versionCode === undefined ||
    info.versionCode === build.versionCode;
  return {
    verified: Boolean(versionOk),
    installed: true,
    reason: versionOk ? 'ok' : 'version_mismatch',
    versionCode: info.versionCode ?? null,
    expectedVersionCode: build.versionCode ?? null,
    versionName: info.versionName || null,
  };
};

const verifyInstalled = (serial, build) => {
  if (!build?.package) return null;
  return verifyBuildAgainstInfo(build, getPackageInfo(serial, build.package));
};

const diagnoseInstallResult = (result) => {
  if (!result || result.ok) return null;
  const detail = result.output || result.stderr || result.error || 'sin detalle';
  if (result.userRestricted) {
    return {
      code: 'MIUI_USER_RESTRICTED',
      title: 'MIUI bloqueó la instalación por USB',
      detail,
      recommendation:
        'Habilita “Instalar vía USB” y “Depuración USB (ajustes de seguridad)”, limpia instalaciones rechazadas y mantén la pantalla desbloqueada.',
      steps: [
        'Ajustes → Instalar vía USB → permitir y limpiar instalaciones rechazadas.',
        'Activar Depuración USB (ajustes de seguridad).',
        'Desbloquear el teléfono y mantener la pantalla encendida.',
        'Reintentar con pocketdeploy install o usar --auto-accept.',
      ],
    };
  }
  if (result.signatureMismatch) {
    return {
      code: 'SIGNATURE_MISMATCH',
      title: 'La app instalada tiene otra firma',
      detail,
      recommendation:
        'Usa la misma clave de firma o desinstala la versión anterior antes de instalar; --force no puede saltar la verificación de firma.',
      steps: [
        'Exporta los datos si los necesitas.',
        'Desinstala la app anterior: adb -s <serial> uninstall <paquete>.',
        'Vuelve a compilar con la misma firma y reintenta.',
      ],
    };
  }
  if (result.downgrade) {
    return {
      code: 'VERSION_DOWNGRADE',
      title: 'Android rechazó una versión menor',
      detail,
      recommendation: 'Compila con un versionCode mayor; el sistema no permite bajar de versión.',
      steps: ['Sube versionCode en el proyecto y genera un APK nuevo.'],
    };
  }
  if (result.insufficientStorage) {
    return {
      code: 'INSUFFICIENT_STORAGE',
      title: 'No hay espacio suficiente en el teléfono',
      detail,
      recommendation: 'Libera espacio en el dispositivo y reintenta.',
      steps: ['Borra caché o archivos temporales del teléfono y vuelve a intentar.'],
    };
  }
  if (result.alreadyExists) {
    return {
      code: 'ALREADY_EXISTS',
      title: 'El paquete ya existe y no se pudo reemplazar',
      detail,
      recommendation: 'Revisa la firma y el versionCode, o desinstala la versión anterior con confirmación.',
      steps: ['Comprueba firma/versión; si aceptas perder datos, desinstala y reinstala.'],
    };
  }
  if (result.timedOut || result.autoAccept?.timedOut) {
    return {
      code: 'INSTALL_TIMEOUT',
      title: 'adb install no terminó a tiempo',
      detail,
      recommendation:
        'Mantén la pantalla desbloqueada; si MIUI muestra un diálogo, confirma con --auto-accept o pulsa Instalar en el teléfono.',
      steps: [
        'Comprueba que la pantalla esté desbloqueada y encendida.',
        'Activa Depuración USB (ajustes de seguridad) si usas --auto-accept.',
        'Reintenta la instalación.',
      ],
    };
  }
  return {
    code: 'INSTALL_FAILED',
    title: 'La instalación falló',
    detail,
    recommendation: 'Revisa la salida de adb y ejecuta pocketdeploy doctor --serial <serial>.',
    steps: [],
  };
};

const install = (serial, apkPath, options = {}) => {
  requireDevice(serial);
  if (!fs.existsSync(apkPath)) {
    throw new PocketDeployError('APK_NOT_FOUND', `No existe el APK: ${apkPath}`, {
      exitCode: 2,
    });
  }

  if (options.autoAccept) {
    return installWithAutoAccept(serial, apkPath, options);
  }

  const result = adb(
    ['install', '-r', path.resolve(apkPath)],
    { serial, timeout: options.timeoutMs ?? 120_000 }
  );
  const parsed = parseInstallOutput(result.stdout, result.stderr);
  const output = {
    ...parsed,
    timedOut: parsed.timedOut || result.error?.code === 'ETIMEDOUT',
    error: result.error?.message || null,
    code: result.code,
    stdout: result.stdout,
    stderr: result.stderr,
  };
  if (output.ok && options.build?.package) {
    output.verification = verifyInstalled(serial, options.build);
  }
  return output;
};

const parseUiNodes = (xml) => {
  const nodes = [];
  const regex = /<node\b([^>]*)\/?>/g;
  let match;
  while ((match = regex.exec(xml))) {
    const attributes = {};
    const attributeRegex = /([A-Za-z0-9_:-]+)="([^"]*)"/g;
    let attribute;
    while ((attribute = attributeRegex.exec(match[1]))) {
      attributes[attribute[1]] = attribute[2];
    }
    if (!attributes.text && !attributes['content-desc']) continue;
    const bounds = attributes.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!bounds) continue;
    nodes.push({
      text: attributes.text || '',
      contentDescription: attributes['content-desc'] || '',
      className: attributes.class || '',
      clickable: attributes.clickable === 'true',
      bounds: {
        left: Number(bounds[1]),
        top: Number(bounds[2]),
        right: Number(bounds[3]),
        bottom: Number(bounds[4]),
      },
    });
  }
  return nodes;
};

const INSTALL_BUTTONS = [
  'instalar',
  'install',
  'continuar',
  'continue',
  'aceptar',
  'ok',
  'allow',
  'permitir',
];

const CANCEL_BUTTONS = ['cancelar', 'cancel', 'denegar', 'deny'];

const findInstallButton = (nodes) =>
  nodes.find((node) => {
    const label = `${node.text} ${node.contentDescription}`.trim().toLowerCase();
    if (!label) return false;
    if (CANCEL_BUTTONS.some((word) => label.includes(word))) return false;
    return INSTALL_BUTTONS.some((word) => label === word || label.includes(word));
  }) || null;

const dumpUi = (serial) => {
  const dump = adb(['shell', 'uiautomator', 'dump', '/sdcard/window_dump.xml'], {
    serial,
    timeout: 8_000,
  });
  if (!dump.ok) return null;
  const read = adb(['exec-out', 'cat', '/sdcard/window_dump.xml'], {
    serial,
    timeout: 8_000,
  });
  if (!read.ok) return null;
  return read.stdout;
};

const tap = (serial, bounds) => {
  const x = Math.round((bounds.left + bounds.right) / 2);
  const y = Math.round((bounds.top + bounds.bottom) / 2);
  return adb(['shell', 'input', 'tap', String(x), String(y)], {
    serial,
    timeout: 8_000,
  });
};

const installWithAutoAccept = async (serial, apkPath, options = {}) => {
  const timeoutMs = options.timeoutMs ?? 90_000;
  const startedAt = Date.now();
  let taps = 0;
  let tapFailures = 0;
  let uiDumps = 0;
  let uiErrors = 0;
  let lastTapped = null;
  let lastTapError = null;

  const child = spawn(ADB, ['-s', serial, 'install', '-r', path.resolve(apkPath)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  let finished = false;
  const exitPromise = new Promise((resolve) => {
    child.on('close', (code) => {
      finished = true;
      resolve(code);
    });
    child.on('error', (error) => {
      finished = true;
      stderr += error.message;
      resolve(-1);
    });
  });

  while (!finished && Date.now() - startedAt < timeoutMs) {
    await sleep(1200);
    if (finished) break;
    const xml = dumpUi(serial);
    if (!xml) {
      uiErrors += 1;
      continue;
    }
    uiDumps += 1;
    const button = findInstallButton(parseUiNodes(xml));
    if (button) {
      const tapResult = tap(serial, button.bounds);
      if (tapResult.ok) {
        taps += 1;
        lastTapped = button.text || button.contentDescription;
      } else {
        tapFailures += 1;
        lastTapError = (tapResult.stderr || tapResult.error?.message || 'tap falló').trim();
      }
    }
  }

  if (!finished) {
    child.kill('SIGTERM');
  }
  const code = await exitPromise;
  adb(['shell', 'rm', '-f', '/sdcard/window_dump.xml'], { serial, timeout: 5_000 });

  const parsed = parseInstallOutput(stdout, stderr);
  const output = {
    ...parsed,
    code,
    stdout,
    stderr,
    autoAccept: {
      taps,
      tapFailures,
      uiDumps,
      uiErrors,
      lastTapped,
      lastTapError,
      timedOut: !finished,
    },
  };
  if (output.ok && options.build?.package) {
    output.verification = verifyInstalled(serial, options.build);
  }
  return output;
};

const launch = (serial, packageName) => {
  if (!packageName) {
    throw new PocketDeployError('PACKAGE_REQUIRED', 'Falta el paquete a lanzar.');
  }
  requireDevice(serial);
  const result = adb(
    ['shell', 'monkey', '-p', packageName, '-c', 'android.intent.category.LAUNCHER', '1'],
    { serial, timeout: 20_000 }
  );
  return {
    ok: result.ok && !/No activities found|monkey aborted/i.test(`${result.stdout}${result.stderr}`),
    stdout: result.stdout,
    stderr: result.stderr,
    code: result.code,
  };
};

const screenshot = (serial, outPath) => {
  requireDevice(serial);
  const result = runBuffer(ADB, ['-s', serial, 'exec-out', 'screencap', '-p'], {
    timeout: 30_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (!result.ok || !result.stdout?.length) {
    throw new PocketDeployError('SCREENSHOT_FAILED', 'No se pudo capturar la pantalla.', {
      detail: result.stderr.trim() || result.error?.message || 'sin salida',
      exitCode: 3,
    });
  }
  const destination = outPath
    ? path.resolve(outPath)
    : path.join('/tmp/opencode', `pocketdeploy-${safeFilePart(serial)}-${Date.now()}.png`);
  ensureDir(path.dirname(destination));
  fs.writeFileSync(destination, result.stdout);
  return destination;
};

const logcat = (serial, lines = 200) => {
  requireDevice(serial);
  const result = adb(
    ['logcat', '-d', '-t', String(lines)],
    { serial, timeout: 30_000, maxBuffer: 32 * 1024 * 1024 }
  );
  return {
    ok: result.ok,
    lines: result.stdout,
    stderr: result.stderr,
  };
};

const getFreeSpace = (serial) => {
  const result = adb(['shell', 'df', '/data'], { serial, timeout: 10_000 });
  if (!result.ok) return null;
  const lines = result.stdout.trim().split(/\r?\n/);
  const dataLine = lines.find((line) => /\/data|\/data\/user/.test(line)) || lines[lines.length - 1];
  const parts = dataLine?.trim().split(/\s+/);
  if (!parts || parts.length < 4) return null;
  const available = Number(parts[3]);
  return Number.isFinite(available) ? available * 1024 : null;
};

const check = (id, status, label, detail, recommendation = null) => ({
  id,
  status,
  label,
  detail,
  recommendation,
});

const doctor = (serial, options = {}) => {
  const checks = [];
  const build = options.build || null;

  if (!adbAvailable()) {
    return [
      check('adb', 'fail', 'adb', 'No está en PATH.', 'Instala Android SDK platform-tools.'),
    ];
  }
  const version = adbVersion();
  checks.push(
    check('adb', 'ok', 'adb', version ? `Disponible (${version}).` : 'Disponible.')
  );

  let device;
  try {
    device = getDeviceInfo(serial, build?.package);
    checks.push(check('device', 'ok', 'Dispositivo', `${device.serial} · ${device.model || '—'}`));
  } catch (error) {
    checks.push(check('device', 'fail', 'Dispositivo', error.message, error.detail || null));
    return checks;
  }

  checks.push(
    check('android', 'ok', 'Android', `${device.android || '—'} (SDK ${device.sdk || '—'})`)
  );
  checks.push(check('abi', 'ok', 'ABI', device.abi || '—'));
  if (device.miui) {
    checks.push(
      check(
        'miui',
        'warn',
        'MIUI',
        `Versión ${device.miui}. Puede pedir confirmación por instalación.`
      )
    );
    const needConfirm = getSetting(serial, 'secure', 'adb_install_need_confirm');
    if (needConfirm !== '') {
      checks.push(
        needConfirm === '0'
          ? check(
              'miui_confirm',
              'ok',
              'Confirmación ADB MIUI',
              'Desactivada (adb_install_need_confirm=0).'
            )
          : check(
              'miui_confirm',
              'warn',
              'Confirmación ADB MIUI',
              `Activada (adb_install_need_confirm=${needConfirm}).`,
              'Cada instalación pedirá confirmación; usa --auto-accept o desactiva la confirmación en ajustes de desarrollador.'
            )
      );
    }
  }

  const usbDebug = getSetting(serial, 'global', 'adb_enabled');
  if (usbDebug !== '') {
    checks.push(
      usbDebug === '1'
        ? check('usb_debug', 'ok', 'Depuración USB', 'Habilitada.')
        : check(
            'usb_debug',
            'warn',
            'Depuración USB',
            `Valor: ${usbDebug}.`,
            'Activa Depuración USB en Opciones de desarrollador.'
          )
    );
  }

  const screen = getScreenState(serial);
  if (screen) {
    if (screen.awake === false) {
      checks.push(
        check(
          'screen',
          'warn',
          'Pantalla',
          `Estado: ${screen.wakefulness || 'apagada'}.`,
          'Desbloquea el teléfono y mantén la pantalla encendida durante la instalación.'
        )
      );
    } else if (screen.locked === true) {
      checks.push(
        check(
          'screen',
          'warn',
          'Pantalla',
          'Bloqueada.',
          'Desbloquea el teléfono antes de instalar o auto-aceptar diálogos.'
        )
      );
    } else {
      checks.push(
        check(
          'screen',
          'ok',
          'Pantalla',
          screen.locked === false ? 'Desbloqueada.' : 'Encendida.'
        )
      );
    }
  }

  const installNonMarket = getSetting(serial, 'secure', 'install_non_market_apps');
  checks.push(
    installNonMarket === '1'
      ? check('unknown_sources', 'ok', 'Orígenes desconocidos', 'Habilitado.')
      : check(
          'unknown_sources',
          'warn',
          'Orígenes desconocidos',
          `Valor: ${installNonMarket || 'vacío'}.`,
          'Activa la instalación de apps de origen desconocido.'
        )
  );

  const development = getSetting(serial, 'global', 'development_settings_enabled');
  checks.push(
    development === '1'
      ? check('developer', 'ok', 'Opciones de desarrollador', 'Habilitadas.')
      : check('developer', 'warn', 'Opciones de desarrollador', 'Deshabilitadas.')
  );

  if (device.app) {
    checks.push(
      check(
        'installed',
        'ok',
        'App instalada',
        `${device.app.versionName || '—'} (vc${device.app.versionCode ?? '—'})`
      )
    );
  } else if (build?.package) {
    checks.push(check('installed', 'warn', 'App instalada', 'No está instalada todavía.'));
  }

  if (build) {
    if (build.package && build.versionCode !== null && device.app?.versionCode) {
      checks.push(
        build.versionCode > device.app.versionCode
          ? check(
              'update',
              'ok',
              'Actualización',
              `vc${build.versionCode} > vc${device.app.versionCode}.`
            )
          : check(
              'update',
              'warn',
              'Actualización',
              `vc${build.versionCode} no es mayor que vc${device.app.versionCode}.`,
              'Compila con un versionCode mayor.'
            )
      );
    }

    checks.push(
      abiCompatible(device.abi, build)
        ? check('abi_match', 'ok', 'ABI del build', `${build.abi} compatible con ${device.abi}.`)
        : check(
            'abi_match',
            'fail',
            'ABI del build',
            `${build.abi} no es compatible con ${device.abi}.`,
            'Usa el APK de la ABI correcta.'
          )
    );
  }

  const freeSpace = getFreeSpace(serial);
  if (freeSpace !== null) {
    checks.push(
      freeSpace > 100 * 1024 * 1024
        ? check('space', 'ok', 'Espacio libre', `${Math.round(freeSpace / (1024 * 1024))} MB.`)
        : check(
            'space',
            'warn',
            'Espacio libre',
            `${Math.round(freeSpace / (1024 * 1024))} MB.`,
            'Libera espacio antes de instalar.'
          )
    );
  }

  return checks;
};

module.exports = {
  ADB,
  adbAvailable,
  adb,
  parseAdbVersion,
  adbVersion,
  parsePowerState,
  parseLockState,
  getScreenState,
  parseDevices,
  listDevices,
  requireDevice,
  getProp,
  getSetting,
  parseDumpsysPackage,
  getPackageInfo,
  getDeviceInfo,
  parseInstallOutput,
  verifyBuildAgainstInfo,
  verifyInstalled,
  diagnoseInstallResult,
  install,
  installWithAutoAccept,
  parseUiNodes,
  findInstallButton,
  launch,
  screenshot,
  logcat,
  getFreeSpace,
  doctor,
};
