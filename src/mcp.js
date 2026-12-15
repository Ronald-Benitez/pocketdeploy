'use strict';

const fs = require('node:fs');
const path = require('node:path');

const {
  PocketDeployError,
  ensureDir,
} = require('./util');
const configModule = require('./config');
const registry = require('./registry');
const state = require('./state');
const projectsModule = require('./projects');
const projectModule = require('./project');
const { analyzeApk } = require('./apk');
const adb = require('./adb');
const net = require('./net');
const { checkInstall, blockingChecks } = require('./install');
const PACKAGE = require('../package.json');

const DEFAULT_PROTOCOL = '2024-11-05';

const toolDefs = [
  {
    name: 'list_projects',
    description: 'Lista los proyectos registrados en PocketDeploy.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_project',
    description: 'Devuelve el proyecto activo, su manifiesto y estado local.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_builds',
    description: 'Lista builds del proyecto activo con filtros opcionales.',
    inputSchema: {
      type: 'object',
      properties: {
        package: { type: 'string' },
        abi: { type: 'string' },
        channel: { type: 'string' },
        limit: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_build',
    description: 'Lee un build por id o prefijo de id.',
    inputSchema: {
      type: 'object',
      properties: { buildId: { type: 'string' } },
      required: ['buildId'],
      additionalProperties: false,
    },
  },
  {
    name: 'register_build',
    description: 'Registra un APK en el proyecto activo con metadatos, SHA-256 y notas.',
    inputSchema: {
      type: 'object',
      properties: {
        apkPath: { type: 'string' },
        notes: { type: 'string' },
        channel: { type: 'string' },
        package: { type: 'string' },
        copy: { type: 'boolean' },
      },
      required: ['apkPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'latest_build',
    description: 'Devuelve el build más reciente que coincida con los filtros.',
    inputSchema: {
      type: 'object',
      properties: {
        package: { type: 'string' },
        abi: { type: 'string' },
        channel: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'prune_builds',
    description: 'Limpia builds inexistentes o archivos huérfanos del proyecto activo.',
    inputSchema: {
      type: 'object',
      properties: {
        force: { type: 'boolean' },
        files: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_devices',
    description: 'Lista dispositivos ADB y la app instalada del paquete elegido.',
    inputSchema: {
      type: 'object',
      properties: { package: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'install_build',
    description: 'Instala un build en un dispositivo con comprobaciones, diagnóstico y verificación.',
    inputSchema: {
      type: 'object',
      properties: {
        buildId: { type: 'string' },
        latest: { type: 'boolean' },
        package: { type: 'string' },
        abi: { type: 'string' },
        serial: { type: 'string' },
        dryRun: { type: 'boolean' },
        force: { type: 'boolean' },
        autoAccept: { type: 'boolean' },
        timeoutMs: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'launch',
    description: 'Lanza la app instalada en el dispositivo.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string' },
        package: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'screenshot',
    description: 'Captura PNG de la pantalla del dispositivo.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string' },
        out: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'logcat',
    description: 'Lee las últimas líneas de logcat del dispositivo.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string' },
        lines: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'doctor',
    description: 'Diagnostica ADB, dispositivo, MIUI, pantalla, espacio y compatibilidad.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string' },
        buildId: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'qr',
    description: 'Genera la URL con token y opcionalmente el SVG QR de descarga de un build.',
    inputSchema: {
      type: 'object',
      properties: {
        buildId: { type: 'string' },
        out: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
];

const textResult = (value, isError = false) => ({
  content: [
    {
      type: 'text',
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
  isError,
});

const errorPayload = (error) => ({
  ok: false,
  error: {
    code: error instanceof PocketDeployError ? error.code : 'INTERNAL_ERROR',
    message: error.message || 'Error ejecutando herramienta',
    detail: error instanceof PocketDeployError ? error.detail : null,
  },
});

const requireArg = (args, name) => {
  if (args[name] === undefined || args[name] === null || args[name] === '') {
    throw new PocketDeployError('BAD_REQUEST', `Falta el argumento "${name}".`);
  }
  return args[name];
};

const listDevicesWithApps = (ctx, packageFilter) => {
  const projectState = state.load(ctx.dataDir);
  const globalFallback =
    projectState.lastPackage ||
    registry.latestBuild(ctx.dataDir, {})?.package ||
    null;
  return adb.listDevices().map((device) => {
    if (device.state !== 'device') return device;
    try {
      const packageName =
        packageFilter ||
        projectState.lastPackages?.[device.serial] ||
        globalFallback;
      const info = adb.getDeviceInfo(device.serial, packageName);
      return {
        serial: info.serial,
        state: info.state,
        model: info.model,
        manufacturer: info.manufacturer,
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
};

const createToolRunner = (ctx) => {
  const config = () => configModule.loadConfig(ctx.configDir);

  const tools = {
    list_projects: () => projectsModule.list().map(projectModule.publicProject),
    get_project: () => ({
      project: ctx.project ? projectModule.publicProject(ctx.project) : null,
      state: state.load(ctx.dataDir),
    }),
    list_builds: (args) =>
      registry.listBuilds(ctx.dataDir, {
        package: args.package,
        abi: args.abi,
        channel: args.channel,
        limit: args.limit ? Number(args.limit) : undefined,
      }),
    get_build: (args) =>
      registry.findBuild(ctx.dataDir, { id: requireArg(args, 'buildId') }),
    register_build: (args) => {
      const apkPath = requireArg(args, 'apkPath');
      const metadata = analyzeApk(apkPath, { package: args.package });
      return registry.addBuild(ctx.dataDir, metadata, {
        notes: args.notes,
        channel: args.channel || config().defaultChannel,
        copy: Boolean(args.copy),
      });
    },
    latest_build: (args) => {
      const build = registry.latestBuild(ctx.dataDir, {
        package: args.package,
        abi: args.abi,
        channel: args.channel,
      });
      if (!build) {
        throw new PocketDeployError('BUILD_NOT_FOUND', 'No hay builds que coincidan.');
      }
      return build;
    },
    prune_builds: (args) =>
      registry.pruneBuilds(ctx.dataDir, {
        force: Boolean(args.force),
        files: Boolean(args.files),
      }),
    list_devices: (args) => listDevicesWithApps(ctx, args.package),
    install_build: async (args) => {
      const device = adb.requireDevice(args.serial);
      if (!args.buildId && !args.latest && !args.package) {
        throw new PocketDeployError(
          'BAD_REQUEST',
          'Indica buildId, latest o package para elegir el build.'
        );
      }
      const latestPackage =
        (args.latest || !args.buildId) && !args.package
          ? state.packageFor(ctx.dataDir, device.serial) || undefined
          : undefined;
      const build = registry.findBuild(ctx.dataDir, {
        id: args.buildId,
        latest: Boolean(args.latest || (!args.buildId && !args.package)),
        package: args.package || latestPackage,
        abi:
          args.abi ||
          (args.latest || (!args.buildId && !args.package)
            ? adb.getDeviceInfo(device.serial, null).abi
            : undefined),
      });
      const { checks } = checkInstall(device.serial, build);
      const blocking = blockingChecks(checks);
      if (blocking.length > 0 && !args.force) {
        return textResult(
          {
            ok: false,
            error: {
              code: 'INSTALL_CHECKS_FAILED',
              message: 'El build no pasa las comprobaciones previas.',
              detail: blocking.map((check) => check.detail).join(' · '),
            },
            data: { checks, build, serial: device.serial },
          },
          true
        );
      }
      if (args.dryRun) {
        return { checks, build, serial: device.serial, installed: false, dryRun: true };
      }
      const result = await adb.install(device.serial, build.path, {
        autoAccept: Boolean(args.autoAccept),
        timeoutMs: args.timeoutMs,
        build,
      });
      const diagnosis = result.ok ? null : adb.diagnoseInstallResult(result);
      if (result.ok) {
        state.recordInstall(ctx.dataDir, device.serial, build.package);
        return {
          serial: device.serial,
          installed: true,
          checks,
          build,
          install: result,
          diagnosis: null,
        };
      }
      return textResult(
        {
          ok: false,
          error: {
            code: 'INSTALL_FAILED',
            message: diagnosis?.title || 'La instalación falló.',
            detail:
              diagnosis?.detail || result.output || result.stderr || 'sin detalle',
          },
          data: {
            serial: device.serial,
            installed: false,
            checks,
            build,
            install: result,
            diagnosis,
          },
        },
        true
      );
    },
    launch: (args) => {
      const device = adb.requireDevice(args.serial);
      const packageName =
        args.package ||
        state.packageFor(ctx.dataDir, device.serial) ||
        registry.latestBuild(ctx.dataDir, {})?.package ||
        null;
      if (!packageName) {
        throw new PocketDeployError('PACKAGE_REQUIRED', 'Falta el paquete; usa package.');
      }
      const result = adb.launch(device.serial, packageName);
      return { serial: device.serial, package: packageName, launch: result };
    },
    screenshot: (args) => {
      const device = adb.requireDevice(args.serial);
      const out = adb.screenshot(device.serial, args.out);
      return {
        serial: device.serial,
        path: out,
        bytes: fs.existsSync(out) ? fs.statSync(out).size : null,
      };
    },
    logcat: (args) => {
      const device = adb.requireDevice(args.serial);
      const lines = args.lines !== undefined ? Number(args.lines) : 200;
      if (!Number.isFinite(lines) || lines <= 0) {
        throw new PocketDeployError('BAD_REQUEST', 'lines debe ser un número positivo.');
      }
      return adb.logcat(device.serial, Math.min(5000, Math.floor(lines)));
    },
    doctor: (args) => {
      const build = args.buildId
        ? registry.findBuild(ctx.dataDir, { id: args.buildId })
        : null;
      const checks = adb.doctor(args.serial, { build });
      return {
        ok: !checks.some((check) => check.status === 'fail'),
        checks,
        build,
      };
    },
    qr: async (args) => {
      const build = args.buildId
        ? registry.findBuild(ctx.dataDir, { id: args.buildId })
        : registry.findBuild(ctx.dataDir, { latest: true });
      const cfg = config();
      const query = ctx.project ? `&project=${encodeURIComponent(ctx.project.id)}` : '';
      const url = net.withToken(
        `${net.baseUrl({ host: cfg.host, port: cfg.port })}/apk/${build.id}${query}`,
        cfg.token
      );
      let svgFile = null;
      if (args.out) {
        svgFile = path.resolve(args.out);
        ensureDir(path.dirname(svgFile));
        const svg = await net.qrSvg(url, { width: 360 });
        fs.writeFileSync(svgFile, svg, 'utf8');
      }
      return { buildId: build.id, url, svgFile };
    },
  };

  return async (name, args = {}) => {
    if (!Object.prototype.hasOwnProperty.call(tools, name)) {
      throw new PocketDeployError('NOT_FOUND', `Herramienta MCP desconocida: ${name}`);
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      throw new PocketDeployError('BAD_REQUEST', 'Los argumentos deben ser un objeto.');
    }
    return tools[name](args);
  };
};

const createMcpHandler = (ctx) => {
  const runTool = createToolRunner(ctx);
  const respond = (id, result) => ({ jsonrpc: '2.0', id, result });
  const fail = (id, code, message, data = undefined) => ({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  });

  return {
    async handle(message) {
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return fail(null, -32600, 'Solicitud inválida');
      }
      if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
        return fail(message.id, -32600, 'Solicitud JSON-RPC inválida');
      }
      if (!Object.prototype.hasOwnProperty.call(message, 'id')) return null;
      const id = message.id;
      const params = message.params || {};
      try {
        if (message.method === 'initialize') {
          return respond(id, {
            protocolVersion: params.protocolVersion || DEFAULT_PROTOCOL,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'pocketdeploy', version: PACKAGE.version },
          });
        }
        if (message.method === 'ping') return respond(id, {});
        if (message.method === 'tools/list') return respond(id, { tools: toolDefs });
        if (message.method === 'resources/list') return respond(id, { resources: [] });
        if (message.method === 'prompts/list') return respond(id, { prompts: [] });
        if (message.method === 'tools/call') {
          if (!params.name) return fail(id, -32602, 'Falta params.name');
          try {
            const data = await runTool(params.name, params.arguments || {});
            if (data && Array.isArray(data.content) && typeof data.isError === 'boolean') {
              return respond(id, data);
            }
            return respond(id, textResult(data));
          } catch (error) {
            return respond(id, textResult(errorPayload(error), true));
          }
        }
        return fail(id, -32601, `Método no encontrado: ${message.method}`);
      } catch (error) {
        return fail(id, -32603, error.message || 'Error interno');
      }
    },
  };
};

module.exports = {
  createMcpHandler,
  createToolRunner,
  toolDefs,
  DEFAULT_PROTOCOL,
};
