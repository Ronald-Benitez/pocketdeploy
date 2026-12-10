'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {
  PocketDeployError,
  formatBytes,
  nowIso,
  safeFilePart,
} = require('./util');
const configModule = require('./config');
const registry = require('./registry');
const { analyzeApk } = require('./apk');
const adb = require('./adb');
const net = require('./net');
const { startServer } = require('./server');
const { checkInstall, blockingChecks } = require('./install');

const parseGlobal = (argv) => {
  const rest = [];
  let dataDir = null;
  let json = false;
  let help = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--data-dir') {
      dataDir = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg.startsWith('--data-dir=')) {
      dataDir = arg.slice('--data-dir='.length);
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    rest.push(arg);
  }

  return { rest, dataDir, json, help };
};

const parse = (args, spec = {}) => {
  const values = new Set(spec.values || []);
  const booleans = new Set(spec.booleans || []);
  const options = {};
  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [name, inline] = arg.slice(2).split('=');
    if (booleans.has(name)) {
      options[name] = true;
      continue;
    }
    if (!values.has(name)) {
      throw new PocketDeployError('USAGE', `Opción desconocida: ${arg}`);
    }
    const value = inline !== undefined ? inline : args[index + 1];
    if (value === undefined || (inline === undefined && value.startsWith('--'))) {
      throw new PocketDeployError('USAGE', `--${name} necesita un valor.`);
    }
    options[name] = value;
    if (inline === undefined) index += 1;
  }

  return { options, positional };
};

const print = (text = '') => process.stdout.write(`${text}\n`);

const printJson = (value) => {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
};

const emit = (json, data, human) => {
  if (json) {
    printJson({ ok: true, data });
    return;
  }
  human();
};

const emitError = (json, error) => {
  const code = error instanceof PocketDeployError ? error.code : 'INTERNAL_ERROR';
  const detail = error instanceof PocketDeployError ? error.detail : null;
  if (json) {
    printJson({ ok: false, error: { code, message: error.message, detail } });
  } else {
    process.stderr.write(`ERROR [${code}] ${error.message}\n`);
    if (detail) process.stderr.write(`  ${detail}\n`);
  }
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
};

const printBuild = (build) => {
  print(`${build.label || build.package || 'Build'} · ${build.versionName || '—'}`);
  print(`  id:        ${build.id}`);
  print(`  paquete:   ${build.package || '—'}`);
  print(`  versión:   ${build.versionName || '—'} (vc${build.versionCode ?? '—'})`);
  print(`  ABI:       ${build.abi}${build.abis?.length > 1 ? ` (${build.abis.join(', ')})` : ''}`);
  print(`  tamaño:    ${formatBytes(build.size)}`);
  print(`  canal:     ${build.channel}`);
  print(`  archivo:   ${build.path}`);
  print(`  creado:    ${formatDate(build.createdAt)}`);
  if (build.notes) print(`  notas:     ${build.notes}`);
  if (build.signature) print(`  firma:     ${build.signature}`);
  if (build.warnings?.length) {
    print('  avisos:');
    for (const warning of build.warnings) print(`    - ${warning}`);
  }
};

const printBuilds = (builds) => {
  if (builds.length === 0) {
    print('No hay builds registrados.');
    return;
  }

  const rows = builds.map((build) => [
    build.id,
    build.versionName || '—',
    String(build.versionCode ?? '—'),
    build.abi,
    formatBytes(build.size),
    build.channel || '—',
    formatDate(build.createdAt),
  ]);

  const headers = ['ID', 'VERSIÓN', 'VC', 'ABI', 'TAMAÑO', 'CANAL', 'FECHA'];
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => row[index].length))
  );

  print(headers.map((header, index) => header.padEnd(widths[index])).join('  '));
  print(widths.map((width) => '-'.repeat(width)).join('  '));
  for (const row of rows) {
    print(row.map((value, index) => value.padEnd(widths[index])).join('  '));
  }
};

const printChecks = (checks) => {
  for (const check of checks) {
    const marker = check.status === 'ok' ? 'OK  ' : check.status === 'warn' ? 'WARN' : 'FAIL';
    print(`  ${marker} ${check.label}: ${check.detail}`);
    if (check.recommendation) print(`       → ${check.recommendation}`);
  }
};

const printDevices = (devices) => {
  if (devices.length === 0) {
    print('No hay dispositivos conectados.');
    return;
  }
  for (const device of devices) {
    print(`${device.serial} · ${device.state}`);
    print(`  modelo:  ${device.model || '—'}`);
    print(`  Android: ${device.android || '—'} (SDK ${device.sdk || '—'})`);
    print(`  ABI:     ${device.abi || '—'}`);
    if (device.miui) print(`  MIUI:    ${device.miui}`);
    if (device.app) {
      print(`  app:     ${device.app.versionName || '—'} (vc${device.app.versionCode ?? '—'})`);
    }
  }
};

const help = () => {
  print(`PocketDeploy ${configModule.VERSION}

Uso:
  pocketdeploy <comando> [opciones]

Comandos:
  add <apk>        Registra un APK
  list             Lista builds
  serve            Levanta la web y la API
  watch <dir>      Indexa APK nuevos de una carpeta
  devices          Lista dispositivos
  install <id>     Instala un build (o --latest)
  launch           Lanza la app instalada
  shot             Captura la pantalla
  logs             Lee logcat
  doctor           Diagnostica ADB y MIUI
  qr <id>          Muestra la URL/QR de descarga
  prune            Limpia entradas de builds inexistentes
  token            Muestra o rota el token

Globales:
  --data-dir <dir> Carpeta de datos (por defecto ./data)
  --json           Salida JSON estable
  --help, -h       Esta ayuda
  --version        Versión

Ejemplos:
  pocketdeploy add dist/apk-local/MiApp-1.0.0-vc10-arm64-v8a.apk --notes "Prueba"
  pocketdeploy serve --port 8787
  pocketdeploy install --latest --serial e6194ac1
  pocketdeploy doctor --serial e6194ac1`);
};

const cmdAdd = (args, ctx) => {
  const { options, positional } = parse(args, {
    values: ['notes', 'channel', 'package'],
    booleans: ['copy'],
  });
  const apkPath = positional[0];
  if (!apkPath) throw new PocketDeployError('USAGE', 'Falta la ruta del APK.');
  const config = configModule.loadConfig(ctx.dataDir);
  const metadata = analyzeApk(apkPath, { package: options.package });
  const result = registry.addBuild(ctx.dataDir, metadata, {
    notes: options.notes,
    channel: options.channel || config.defaultChannel,
    copy: Boolean(options.copy),
  });

  emit(ctx.json, result, () => {
    print(result.created ? 'Build registrado.' : 'El build ya estaba registrado.');
    printBuild(result.build);
  });
};

const cmdList = (args, ctx) => {
  const { options } = parse(args, {
    values: ['package', 'abi', 'channel', 'limit'],
  });
  const builds = registry.listBuilds(ctx.dataDir, {
    package: options.package,
    abi: options.abi,
    channel: options.channel,
    limit: options.limit ? Number(options.limit) : undefined,
  });
  emit(ctx.json, builds, () => printBuilds(builds));
};

const cmdServe = async (args, ctx) => {
  const { options } = parse(args, { values: ['port', 'host'] });
  const config = configModule.loadConfig(ctx.dataDir);
  if (options.port) {
    const port = Number(options.port);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new PocketDeployError('USAGE', '--port necesita un entero entre 1 y 65535.');
    }
    config.port = port;
  }
  if (options.host) config.host = options.host;

  const { server, publicBase } = startServer({ dataDir: ctx.dataDir, config });

  await new Promise((resolve, reject) => {
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(
          new PocketDeployError('PORT_IN_USE', `El puerto ${config.port} ya está en uso.`, {
            exitCode: 4,
          })
        );
        return;
      }
      reject(error);
    });
    server.listen(config.port, config.host, resolve);
  });

  const address = server.address();
  if (address && typeof address === 'object') config.port = address.port;
  const base = publicBase();
  const panel = net.withToken(`${base}/`, config.token);
  const mobile = net.withToken(`${base}/m`, config.token);

  if (ctx.json) {
    printJson({
      ok: true,
      data: { url: base, panel, mobile, token: config.token },
    });
  } else {
    print(`PocketDeploy ${configModule.VERSION}`);
    print(`Panel:  ${panel}`);
    print(`Móvil:  ${mobile}`);
    print(`Token:  ${config.token}`);
    print('Ctrl+C para detener.');
  }

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  await new Promise(() => {});
};

const cmdWatch = async (args, ctx) => {
  const { options, positional } = parse(args, { values: ['channel'] });
  const directory = positional[0];
  if (!directory) throw new PocketDeployError('USAGE', 'Falta la carpeta a vigilar.');
  const absolute = path.resolve(directory);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isDirectory()) {
    throw new PocketDeployError('DIR_NOT_FOUND', `No existe la carpeta: ${absolute}`, {
      exitCode: 2,
    });
  }

  const config = configModule.loadConfig(ctx.dataDir);
  const channel = options.channel || config.defaultChannel;
  const seen = new Set();

  const scan = () => {
    const files = fs
      .readdirSync(absolute)
      .filter((entry) => entry.toLowerCase().endsWith('.apk'));
    for (const file of files) {
      const apkPath = path.join(absolute, file);
      try {
        const metadata = analyzeApk(apkPath);
        if (seen.has(metadata.sha256)) continue;
        seen.add(metadata.sha256);
        const result = registry.addBuild(ctx.dataDir, metadata, { channel });
        if (result.created) {
          print(`Nuevo build: ${result.build.id} · ${result.build.versionName || '—'} · ${result.build.abi}`);
        }
      } catch (error) {
        process.stderr.write(`AVISO ${file}: ${error.message}\n`);
      }
    }
  };

  scan();
  let timer = null;
  const watcher = fs.watch(absolute, (event, filename) => {
    if (filename && !filename.toLowerCase().endsWith('.apk')) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(scan, 800);
  });

  print(`Vigilando ${absolute} (canal ${channel}). Ctrl+C para detener.`);
  await new Promise((resolve) => {
    process.once('SIGINT', () => {
      watcher.close();
      resolve();
    });
    process.once('SIGTERM', () => {
      watcher.close();
      resolve();
    });
  });
};

const cmdDevices = (args, ctx) => {
  const { options } = parse(args, { values: ['package'] });
  const config = configModule.loadConfig(ctx.dataDir);
  const globalFallback =
    config.lastPackage || registry.latestBuild(ctx.dataDir, {})?.package || null;
  const devices = adb.listDevices().map((device) => {
    if (device.state !== 'device') return device;
    try {
      const packageName =
        options.package || config.lastPackages?.[device.serial] || globalFallback;
      const info = adb.getDeviceInfo(device.serial, packageName);
      return {
        serial: info.serial,
        state: info.state,
        model: info.model,
        android: info.android,
        sdk: info.sdk,
        abi: info.abi,
        miui: info.miui,
        app: info.app,
      };
    } catch (error) {
      return { ...device, error: error.message };
    }
  });
  emit(ctx.json, devices, () => printDevices(devices));
};

const cmdInstall = async (args, ctx) => {
  const { options, positional } = parse(args, {
    values: ['serial', 'package', 'abi'],
    booleans: ['latest', 'auto-accept', 'dry-run', 'force'],
  });
  if (!positional[0] && !options.latest) {
    throw new PocketDeployError('USAGE', 'Indica un id o usa --latest.');
  }

  const device = adb.requireDevice(options.serial);
  const config = configModule.loadConfig(ctx.dataDir);
  const latestPackage =
    options.latest && !options.package
      ? config.lastPackages?.[device.serial] || config.lastPackage || undefined
      : undefined;
  const build = registry.findBuild(ctx.dataDir, {
    id: positional[0],
    latest: Boolean(options.latest),
    package: options.package || latestPackage,
    abi: options.abi || (options.latest ? adb.getDeviceInfo(device.serial, null).abi : undefined),
  });

  const { checks } = checkInstall(device.serial, build);
  const blocking = blockingChecks(checks);

  if (!ctx.json) {
    print(`Build ${build.id} · ${build.versionName || '—'} (vc${build.versionCode ?? '—'})`);
    printChecks(checks);
  }

  if (blocking.length > 0 && !options.force) {
    throw new PocketDeployError(
      'INSTALL_CHECKS_FAILED',
      'El build no pasa las comprobaciones previas.',
      {
        detail: blocking.map((check) => check.detail).join(' · '),
        exitCode: 3,
      }
    );
  }

  if (options['dry-run']) {
    emit(ctx.json, { checks, installed: false, dryRun: true }, () => print('Dry run: no se instaló nada.'));
    return;
  }

  if (!ctx.json) print('Instalando...');
  const result = await adb.install(device.serial, build.path, {
    autoAccept: Boolean(options['auto-accept']),
  });

  if (result.ok) {
    registry.updateConfigAfterInstall(
      ctx.dataDir,
      configModule.loadConfig(ctx.dataDir),
      device.serial,
      build.package
    );
  }

  if (ctx.json) {
    printJson({
      ok: result.ok,
      data: { checks, build, install: result },
      ...(result.ok
        ? {}
        : {
            error: {
              code: 'INSTALL_FAILED',
              message: 'La instalación falló.',
              detail: result.output || result.stderr || 'sin detalle',
            },
          }),
    });
  } else if (result.ok) {
    print(`Instalado en ${device.serial}.`);
    if (result.autoAccept) print(`Auto-aceptado: ${result.autoAccept.taps} toque(s).`);
  } else {
    print('La instalación falló.');
    if (result.output) print(result.output);
  }

  if (!result.ok) process.exitCode = 3;
};

const cmdLaunch = (args, ctx) => {
  const { options } = parse(args, { values: ['serial', 'package'] });
  const config = configModule.loadConfig(ctx.dataDir);
  const device = adb.requireDevice(options.serial);
  let packageName =
    options.package ||
    config.lastPackages?.[device.serial] ||
    config.lastPackage;
  if (!packageName) {
    const latest = registry.latestBuild(ctx.dataDir, {});
    packageName = latest?.package || null;
  }
  if (!packageName) {
    throw new PocketDeployError('PACKAGE_REQUIRED', 'Falta el paquete; usa --package.');
  }
  const result = adb.launch(device.serial, packageName);
  emit(ctx.json, { serial: device.serial, package: packageName, launch: result }, () => {
    if (result.ok) print(`Lanzado ${packageName} en ${device.serial}.`);
    else {
      print(`No se pudo lanzar ${packageName}.`);
      if (result.stderr) print(result.stderr.trim());
    }
  });
  if (!result.ok) process.exitCode = 3;
};

const cmdShot = (args, ctx) => {
  const { options } = parse(args, { values: ['serial', 'out'] });
  const device = adb.requireDevice(options.serial);
  const out = adb.screenshot(device.serial, options.out);
  emit(ctx.json, { serial: device.serial, path: out }, () => print(`Captura: ${out}`));
};

const cmdLogs = (args, ctx) => {
  const { options } = parse(args, { values: ['serial', 'lines'] });
  const device = adb.requireDevice(options.serial);
  const lines = options.lines ? Number(options.lines) : 200;
  const result = adb.logcat(device.serial, lines);
  emit(ctx.json, result, () => {
    process.stdout.write(result.lines || result.stderr || '');
  });
};

const cmdDoctor = (args, ctx) => {
  const { options } = parse(args, { values: ['serial', 'build'] });
  const serial = options.serial;
  const build = options.build
    ? registry.findBuild(ctx.dataDir, { id: options.build })
    : null;
  const checks = adb.doctor(serial, { build });
  const hasFail = checks.some((check) => check.status === 'fail');
  if (ctx.json) {
    printJson({ ok: !hasFail, data: { checks, build } });
  } else {
    print(`Doctor${serial ? ` · ${serial}` : ''}`);
    printChecks(checks);
  }
  if (hasFail) process.exitCode = 1;
};

const cmdQr = async (args, ctx) => {
  const { options, positional } = parse(args, { values: ['out'] });
  const build = registry.findBuild(ctx.dataDir, { id: positional[0] });
  const config = configModule.loadConfig(ctx.dataDir);
  const url = net.withToken(
    `${net.baseUrl({ host: config.host, port: config.port })}/apk/${build.id}`,
    config.token
  );
  let svgFile = null;
  if (options.out) {
    svgFile = path.resolve(options.out);
    const svg = await net.qrSvg(url, { width: 360 });
    fs.writeFileSync(svgFile, svg, 'utf8');
  }
  emit(ctx.json, { url, svgFile }, () => {
    print(`QR: ${url}`);
    if (svgFile) print(`SVG: ${svgFile}`);
  });
};

const cmdPrune = (args, ctx) => {
  const { options } = parse(args, { booleans: ['force', 'files'] });
  const result = registry.pruneBuilds(ctx.dataDir, {
    force: Boolean(options.force),
    files: Boolean(options.files),
  });
  emit(ctx.json, result, () => {
    if (result.requiresForce) {
      print(`Hay ${result.missing.length} build(s) con archivo inexistente:`);
      for (const entry of result.missing) print(`  ${entry.id} → ${entry.path}`);
      print('Usa --force para quitarlos del registro.');
      return;
    }
    print(`Eliminados del registro: ${result.removed.length}.`);
    print(`Archivos borrados: ${result.deletedFiles}.`);
  });
  if (result.requiresForce) process.exitCode = 1;
};

const cmdToken = (args, ctx) => {
  const { options } = parse(args, { booleans: ['show', 'rotate'] });
  const config = configModule.loadConfig(ctx.dataDir);
  if (options.rotate) {
    const token = configModule.rotateToken(ctx.dataDir);
    emit(ctx.json, { token, rotated: true }, () => print(`Token rotado: ${token}`));
    return;
  }
  emit(ctx.json, { token: config.token, rotated: false }, () => print(config.token));
};

const main = async (argv = process.argv.slice(2)) => {
  const global = parseGlobal(argv);

  if (global.help || global.rest.length === 0) {
    help();
    return;
  }

  const command = global.rest.shift();
  if (command === 'version' || command === '--version') {
    print(configModule.VERSION);
    return;
  }

  const ctx = {
    dataDir: configModule.resolveDataDir(global.dataDir),
    json: global.json,
  };

  try {
    switch (command) {
      case 'add':
        cmdAdd(global.rest, ctx);
        break;
      case 'list':
        cmdList(global.rest, ctx);
        break;
      case 'serve':
        await cmdServe(global.rest, ctx);
        break;
      case 'watch':
        await cmdWatch(global.rest, ctx);
        break;
      case 'devices':
        cmdDevices(global.rest, ctx);
        break;
      case 'install':
        await cmdInstall(global.rest, ctx);
        break;
      case 'launch':
        cmdLaunch(global.rest, ctx);
        break;
      case 'shot':
        cmdShot(global.rest, ctx);
        break;
      case 'logs':
        cmdLogs(global.rest, ctx);
        break;
      case 'doctor':
        cmdDoctor(global.rest, ctx);
        break;
      case 'qr':
        await cmdQr(global.rest, ctx);
        break;
      case 'prune':
        cmdPrune(global.rest, ctx);
        break;
      case 'token':
        cmdToken(global.rest, ctx);
        break;
      case 'help':
        help();
        break;
      default:
        throw new PocketDeployError('USAGE', `Comando desconocido: ${command}`);
    }
  } catch (error) {
    emitError(global.json, error);
    const exitCode = error instanceof PocketDeployError ? error.exitCode : 1;
    process.exitCode = exitCode;
  }
};

module.exports = {
  main,
  parse,
  parseGlobal,
  help,
};
