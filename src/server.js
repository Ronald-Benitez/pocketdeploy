'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const {
  PocketDeployError,
  formatBytes,
  readJson,
  safeFilePart,
} = require('./util');
const configModule = require('./config');
const registry = require('./registry');
const state = require('./state');
const { analyzeApk } = require('./apk');
const adb = require('./adb');
const net = require('./net');
const auth = require('./auth');
const { checkInstall, blockingChecks } = require('./install');

const WEB_DIR = path.join(configModule.ROOT, 'web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
};

const STATUS_BY_CODE = {
  APK_NOT_FOUND: 404,
  APK_INVALID: 422,
  BUILD_NOT_FOUND: 404,
  BUILD_AMBIGUOUS: 409,
  PROJECT_NOT_FOUND: 404,
  PROJECT_REQUIRED: 400,
  PROJECT_ID_CONFLICT: 409,
  PROJECT_MANIFEST_INVALID: 422,
  DEVICE_NOT_FOUND: 404,
  DEVICE_NOT_READY: 409,
  NO_DEVICE: 400,
  MULTIPLE_DEVICES: 400,
  ADB_NOT_FOUND: 503,
  ADB_FAILED: 502,
  SCREENSHOT_FAILED: 502,
  CORRUPT_JSON: 500,
  WRITE_FAILED: 500,
  UNAUTHORIZED: 401,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
};

const statusFor = (code) => STATUS_BY_CODE[code] || 500;

const sendJson = (res, status, payload) => {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
};

const sendError = (res, error) => {
  const code = error instanceof PocketDeployError ? error.code : 'INTERNAL_ERROR';
  const status = statusFor(code);
  sendJson(res, status, {
    error: {
      code,
      message: error.message || 'Error interno.',
      detail: error.detail || null,
    },
  });
};

const sendText = (res, status, text, contentType = 'text/plain; charset=utf-8') => {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const unauthorizedPage = (res) => {
  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PocketDeploy · Acceso</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;min-height:100vh;margin:0}main{max-width:34rem;padding:2rem;background:#1e293b;border:1px solid #334155;border-radius:16px}h1{margin-top:0}code{background:#0f172a;padding:.15rem .35rem;border-radius:6px}</style>
</head>
<body><main><h1>Acceso con token</h1>
<p>Esta página requiere el token de PocketDeploy. Abre la URL que imprime <code>pocketdeploy serve</code> o el QR del panel.</p>
<p>Si el token se perdió, ejecuta <code>pocketdeploy token --show</code> en la PC.</p>
</main></body></html>`;
  sendText(res, 401, html, 'text/html; charset=utf-8');
};

const safeUrlForLog = (req) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    url.searchParams.delete('t');
    return `${req.method} ${url.pathname}${url.search}`;
  } catch {
    return `${req.method} ${req.url}`;
  }
};

const readBody = (req, limit = 1024 * 1024) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new PocketDeployError('BAD_REQUEST', 'El cuerpo de la petición es demasiado grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new PocketDeployError('BAD_REQUEST', 'El cuerpo no es JSON válido.'));
      }
    });
    req.on('error', reject);
  });

const serveStatic = (res, file) => {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    sendText(res, 404, 'No encontrado.');
    return;
  }
  const extension = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    'Content-Type': MIME[extension] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
};

const serveApk = (req, res, build) => {
  if (!fs.existsSync(build.path)) {
    throw new PocketDeployError(
      'APK_NOT_FOUND',
      `El archivo del build ${build.id} ya no existe.`,
      { detail: build.path }
    );
  }
  const filename = `${safeFilePart(build.label || build.package || 'app')}-${safeFilePart(build.versionName || 'build')}-vc${build.versionCode ?? '0'}-${safeFilePart(build.abi)}.apk`;
  const stat = fs.statSync(build.path);
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Length': stat.size,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(build.path).pipe(res);
};

const deviceSummary = (device, packageName = null) => {
  try {
    const info = adb.getDeviceInfo(device.serial, packageName);
    return {
      ...device,
      manufacturer: info.manufacturer,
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
};

const startServer = ({
  dataDir,
  projects: projectInput,
  config,
  logger = console,
} = {}) => {
  const resolvedConfig = config || configModule.loadConfig(configModule.resolveConfigDir());
  const startedAt = new Date().toISOString();

  const normalizeProject = (entry, fallbackId) => ({
    id: entry.id || fallbackId,
    name: entry.name || entry.id || fallbackId,
    root: entry.root || null,
    stateDir: entry.stateDir || entry.root || configModule.resolveDataDir(dataDir),
    manifest: entry.manifest || null,
  });

  const projectList =
    Array.isArray(projectInput) && projectInput.length > 0
      ? projectInput.map((entry, index) => normalizeProject(entry, `project-${index + 1}`))
      : [
          normalizeProject(
            { id: 'default', name: 'PocketDeploy', root: dataDir, stateDir: dataDir },
            'default'
          ),
        ];

  const defaultProject = projectList[0];
  const findProject = (id) =>
    projectList.find(
      (entry) =>
        entry.id === id ||
        (entry.root && path.resolve(entry.root) === path.resolve(String(id)))
    ) || null;

  const projectFrom = (url, body = null) => {
    const ref = body?.project || url.searchParams.get('project');
    if (!ref) return defaultProject;
    const found = findProject(ref);
    if (!found) {
      throw new PocketDeployError(
        'PROJECT_NOT_FOUND',
        `No hay proyecto "${ref}" en este gateway.`,
        { detail: projectList.map((entry) => entry.id).join(', ') }
      );
    }
    return found;
  };

  const withProject = (entry, build) => ({
    ...build,
    projectId: entry.id,
    projectName: entry.name,
  });

  const listBuildsFor = (entry, filters = {}) =>
    registry
      .listBuilds(entry.stateDir, filters)
      .map((build) => withProject(entry, build));

  const listAllBuilds = (filters = {}) => {
    const limit = filters.limit ? Number(filters.limit) : null;
    const builds = projectList.flatMap((entry) =>
      listBuildsFor(entry, { ...filters, limit: undefined })
    );
    builds.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return limit ? builds.slice(0, limit) : builds;
  };

  const findBuildAnywhere = (id, projectHint = null) => {
    if (projectHint) {
      return {
        project: projectHint,
        build: registry.findBuild(projectHint.stateDir, { id }),
      };
    }
    for (const entry of projectList) {
      try {
        return { project: entry, build: registry.findBuild(entry.stateDir, { id }) };
      } catch (error) {
        if (error.code !== 'BUILD_NOT_FOUND') throw error;
      }
    }
    throw new PocketDeployError('BUILD_NOT_FOUND', 'No se encontró el build.', {
      detail: id,
    });
  };

  const stateFor = (entry) => state.load(entry.stateDir);

  const authorized = (req, url) => auth.isAuthorized(req, url, resolvedConfig.token);

  const maybeSetCookieAndRedirect = (req, res, url, pathname) => {
    const queryToken = auth.tokenFromQuery(url);
    if (queryToken && auth.safeEqual(queryToken, resolvedConfig.token)) {
      res.writeHead(302, {
        Location: pathname,
        'Set-Cookie': auth.cookieHeader(resolvedConfig.token),
        'Cache-Control': 'no-store',
      });
      res.end();
      return true;
    }
    return false;
  };

  const publicBase = () => net.baseUrl({ host: resolvedConfig.host, port: resolvedConfig.port });

  const handle = async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(url.pathname);
    logger.log?.(`[http] ${safeUrlForLog(req)}`);

    try {
      let scopedProject = null;
      const projectRoute = pathname.match(/^\/api\/projects\/([^/]+)(\/.*)?$/);
      if (projectRoute) {
        scopedProject = findProject(projectRoute[1]);
        if (!scopedProject) {
          throw new PocketDeployError(
            'PROJECT_NOT_FOUND',
            `No hay proyecto "${projectRoute[1]}" en este gateway.`
          );
        }
        const rest = projectRoute[2] || '/';
        if (rest === '/') {
          pathname = '/api/project';
        } else if (rest === '/builds' || rest.startsWith('/builds/')) {
          pathname = `/api${rest}`;
        } else if (rest === '/devices' || rest.startsWith('/devices/')) {
          pathname = `/api${rest}`;
        } else {
          pathname = rest;
        }
      }

      if (pathname === '/health') {
        return sendJson(res, 200, { ok: true, service: 'pocketdeploy', startedAt });
      }

      if (pathname === '/api/config') {
        return sendJson(res, 200, {
          ok: true,
          version: configModule.VERSION,
          port: resolvedConfig.port,
          host: resolvedConfig.host,
          lanUrl: publicBase(),
          tokenRequired: true,
          startedAt,
          projects: projectList.map((entry) => ({ id: entry.id, name: entry.name })),
          defaultProject: defaultProject.id,
        });
      }

      if (pathname === '/styles.css' || pathname === '/app.js' || pathname === '/mobile.js') {
        return serveStatic(res, path.join(WEB_DIR, pathname.slice(1)));
      }

      if (
        pathname === '/manifest.webmanifest' ||
        pathname === '/sw.js' ||
        pathname === '/offline.html' ||
        pathname.startsWith('/icons/')
      ) {
        const file = path.resolve(WEB_DIR, pathname.slice(1));
        if (file.startsWith(WEB_DIR) && serveStatic(res, file)) return;
      }

      if (pathname === '/' && req.method === 'GET') {
        if (maybeSetCookieAndRedirect(req, res, url, '/')) return;
        if (!authorized(req, url)) return unauthorizedPage(res);
        return serveStatic(res, path.join(WEB_DIR, 'index.html'));
      }

      if (pathname === '/m' && req.method === 'GET') {
        if (maybeSetCookieAndRedirect(req, res, url, '/m')) return;
        if (!authorized(req, url)) return unauthorizedPage(res);
        return serveStatic(res, path.join(WEB_DIR, 'mobile.html'));
      }

      if (!authorized(req, url)) {
        return sendJson(res, 401, {
          error: {
            code: 'UNAUTHORIZED',
            message: 'Token ausente o inválido.',
            detail: 'Abre la URL con ?t=<token> o envía Authorization: Bearer <token>.',
          },
        });
      }

      if (pathname === '/api/projects' && req.method === 'GET') {
        const data = projectList.map((entry) => ({
          id: entry.id,
          name: entry.name,
          root: entry.root,
          manifest: entry.manifest,
          builds: registry.listBuilds(entry.stateDir, {}).length,
          lastPackage: stateFor(entry).lastPackage,
        }));
        return sendJson(res, 200, { ok: true, data });
      }

      if (scopedProject && pathname === '/api/project' && req.method === 'GET') {
        const builds = registry.listBuilds(scopedProject.stateDir, {});
        return sendJson(res, 200, {
          ok: true,
          data: {
            id: scopedProject.id,
            name: scopedProject.name,
            root: scopedProject.root,
            manifest: scopedProject.manifest,
            builds: builds.length,
            lastPackage: stateFor(scopedProject).lastPackage,
            lastPackages: stateFor(scopedProject).lastPackages,
          },
        });
      }

      if (pathname === '/api/builds' && req.method === 'GET') {
        const filters = {
          package: url.searchParams.get('package') || undefined,
          abi: url.searchParams.get('abi') || undefined,
          channel: url.searchParams.get('channel') || undefined,
          limit: url.searchParams.get('limit')
            ? Number(url.searchParams.get('limit'))
            : undefined,
        };
        const requestedProject = scopedProject || (url.searchParams.get('project') ? projectFrom(url) : null);
        const builds = requestedProject
          ? listBuildsFor(requestedProject, filters)
          : listAllBuilds(filters);
        return sendJson(res, 200, { ok: true, data: builds });
      }

      if (pathname === '/api/builds' && req.method === 'POST') {
        const body = await readBody(req);
        if (!body.path) {
          throw new PocketDeployError('BAD_REQUEST', 'Falta path del APK.');
        }
        const targetProject = scopedProject || projectFrom(url, body);
        const metadata = analyzeApk(body.path, { package: body.package });
        const result = registry.addBuild(targetProject.stateDir, metadata, {
          notes: body.notes,
          channel: body.channel || resolvedConfig.defaultChannel,
          copy: Boolean(body.copy),
        });
        return sendJson(res, result.created ? 201 : 200, {
          ok: true,
          data: withProject(targetProject, result.build),
          created: result.created,
        });
      }

      const buildMatch = pathname.match(/^\/api\/builds\/([^/]+)$/);
      if (buildMatch && req.method === 'GET') {
        const found = findBuildAnywhere(buildMatch[1], scopedProject);
        return sendJson(res, 200, {
          ok: true,
          data: withProject(found.project, found.build),
        });
      }

      const apkMatch = pathname.match(/^\/apk\/([^/]+)$/);
      if (apkMatch && req.method === 'GET') {
        const found = findBuildAnywhere(apkMatch[1], scopedProject);
        return serveApk(req, res, found.build);
      }

      const qrMatch = pathname.match(/^\/qr\/([^/]+)\.svg$/);
      if (qrMatch && req.method === 'GET') {
        const found = findBuildAnywhere(qrMatch[1], scopedProject);
        const downloadUrl = net.withToken(
          `${publicBase()}/apk/${found.build.id}?project=${encodeURIComponent(found.project.id)}`,
          resolvedConfig.token
        );
        const svg = await net.qrSvg(downloadUrl, { width: 360 });
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.end(svg);
      }

      if (pathname === '/latest' && req.method === 'GET') {
        const targetProject = scopedProject || projectFrom(url);
        const build = registry.latestBuild(targetProject.stateDir, {
          package: url.searchParams.get('package') || undefined,
          abi: url.searchParams.get('abi') || undefined,
        });
        if (!build) {
          throw new PocketDeployError('BUILD_NOT_FOUND', 'No hay builds que coincidan.');
        }
        return sendJson(res, 200, {
          ok: true,
          data: withProject(targetProject, build),
        });
      }

      if (pathname === '/api/devices' && req.method === 'GET') {
        const targetProject = scopedProject || projectFrom(url);
        const requestedPackage = url.searchParams.get('package') || null;
        const projectState = stateFor(targetProject);
        const globalFallback =
          projectState.lastPackage ||
          registry.latestBuild(targetProject.stateDir, {})?.package ||
          null;
        const devices = adb.listDevices().map((device) =>
          deviceSummary(
            device,
            requestedPackage ||
              projectState.lastPackages?.[device.serial] ||
              globalFallback
          )
        );
        return sendJson(res, 200, { ok: true, data: devices });
      }

      const deviceMatch = pathname.match(/^\/api\/devices\/([^/]+)\/([^/]+)$/);
      if (deviceMatch) {
        const serial = deviceMatch[1];
        const action = deviceMatch[2];

        if (action === 'install' && req.method === 'POST') {
          const body = await readBody(req);
          let targetProject = scopedProject || projectFrom(url, body);
          let build;
          if (body.buildId) {
            const found = findBuildAnywhere(body.buildId, scopedProject);
            targetProject = found.project;
            build = found.build;
          } else {
            const projectState = stateFor(targetProject);
            const targetPackage =
              body.package ||
              projectState.lastPackages?.[serial] ||
              projectState.lastPackage ||
              undefined;
            build = registry.findBuild(targetProject.stateDir, {
              latest: true,
              package: targetPackage,
              abi: body.abi,
            });
          }
          const { checks } = checkInstall(serial, build);
          const blocking = blockingChecks(checks);
          if (blocking.length > 0 && !body.force) {
            return sendJson(res, 409, {
              ok: false,
              data: { checks, blocking, projectId: targetProject.id },
              error: {
                code: 'INSTALL_CHECKS_FAILED',
                message: 'El build no pasa las comprobaciones previas.',
                detail: blocking.map((check) => check.detail).join(' · '),
              },
            });
          }
          if (body.dryRun) {
            return sendJson(res, 200, {
              ok: true,
              data: {
                checks,
                installed: false,
                dryRun: true,
                build: withProject(targetProject, build),
                projectId: targetProject.id,
              },
            });
          }
          const result = await adb.install(serial, build.path, {
            autoAccept: Boolean(body.autoAccept),
            timeoutMs: body.timeoutMs,
            build,
          });
          const diagnosis = result.ok ? null : adb.diagnoseInstallResult(result);
          if (result.ok) {
            state.recordInstall(targetProject.stateDir, serial, build.package);
          }
          return sendJson(res, result.ok ? 200 : 500, {
            ok: result.ok,
            data: {
              checks,
              build: withProject(targetProject, build),
              projectId: targetProject.id,
              install: result,
              diagnosis,
            },
            error: result.ok
              ? undefined
              : {
                  code: 'INSTALL_FAILED',
                  message: diagnosis?.title || 'La instalación falló.',
                  detail:
                    diagnosis?.detail || result.output || result.stderr || 'sin detalle',
                },
          });
        }

        if (action === 'launch' && req.method === 'POST') {
          const body = await readBody(req);
          const targetProject = scopedProject || projectFrom(url, body);
          const projectState = stateFor(targetProject);
          const packageName =
            body.package ||
            projectState.lastPackages?.[serial] ||
            projectState.lastPackage;
          if (!packageName) {
            throw new PocketDeployError(
              'PACKAGE_REQUIRED',
              'Falta el paquete; instala un build o envía package.'
            );
          }
          const result = adb.launch(serial, packageName);
          return sendJson(res, result.ok ? 200 : 500, {
            ok: result.ok,
            data: {
              package: packageName,
              projectId: targetProject.id,
              launch: result,
            },
            error: result.ok
              ? undefined
              : { code: 'LAUNCH_FAILED', message: 'No se pudo lanzar la app.', detail: result.stderr },
          });
        }

        if (action === 'screenshot' && req.method === 'GET') {
          const temp = path.join(
            '/tmp/opencode',
            `pocketdeploy-${safeFilePart(serial)}-${Date.now()}.png`
          );
          adb.screenshot(serial, temp);
          const body = fs.readFileSync(temp);
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Content-Length': body.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          return res.end(body);
        }

        if (action === 'logcat' && req.method === 'GET') {
          const lines = Number(url.searchParams.get('lines') || 200);
          const result = adb.logcat(serial, lines);
          return sendJson(res, 200, { ok: true, data: result });
        }

        if (action === 'doctor' && req.method === 'POST') {
          const body = await readBody(req);
          const found = body.buildId
            ? findBuildAnywhere(body.buildId, scopedProject)
            : null;
          const checks = adb.doctor(serial, { build: found?.build || null });
          return sendJson(res, 200, {
            ok: true,
            data: {
              checks,
              build: found ? withProject(found.project, found.build) : null,
              projectId: (found?.project || scopedProject)?.id || null,
            },
          });
        }
      }

      throw new PocketDeployError('NOT_FOUND', `Ruta no encontrada: ${pathname}`);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendError(res, error);
    }
  };

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => sendError(res, error));
  });

  server.on('clientError', (error, socket) => {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  return {
    server,
    config: resolvedConfig,
    dataDir: dataDir ? configModule.resolveDataDir(dataDir) : null,
    projects: projectList,
    publicBase,
  };
};

module.exports = {
  startServer,
  MIME,
  statusFor,
  sendJson,
  sendError,
  readBody,
  unauthorizedPage,
};
