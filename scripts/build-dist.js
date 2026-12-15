'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const out = path.join(root, 'dist', 'pocketdeploy');

const copy = (relative) => {
  const source = path.join(root, relative);
  if (!fs.existsSync(source)) return;
  const destination = path.join(out, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of ['bin', 'src', 'web', 'package.json', 'package-lock.json', 'README.md', 'AGENTS.md', 'node_modules']) {
  copy(entry);
}

const contract = `# PocketDeploy ${version} · contrato para agentes

Ejecuta el CLI desde la carpeta del proyecto (invocando el dist por ruta) o
desde el propio dist:

\`\`\`bash
node /ruta/a/dist/pocketdeploy/bin/pocketdeploy.js <comando> --json
\`\`\`

## Proyecto

Cada proyecto declara \`.devtools/project.json\` (versionado, sin secretos).
Los builds y el último paquete por dispositivo viven en
\`.devtools/local/pocketdeploy/\` (fuera de Git). El índice de proyectos vive en
\`$XDG_DATA_HOME/pocketdeploy/projects.json\` y es reconstruible.

\`\`\`bash
pocketdeploy project init --id mi-app --name "Mi App" --package com.ejemplo.app
pocketdeploy project add /ruta/al/proyecto
pocketdeploy project list
\`\`\`

## Flujo típico

\`\`\`bash
pocketdeploy add dist/apk-local/App-1.0.0-vc10-arm64-v8a.apk --notes "build"
pocketdeploy list --json
pocketdeploy serve --port 8787
pocketdeploy devices --json
pocketdeploy install --latest --serial <serial> --dry-run
pocketdeploy install --latest --serial <serial>
pocketdeploy launch --serial <serial>
pocketdeploy shot --serial <serial>
pocketdeploy logs --serial <serial> --lines 200
pocketdeploy doctor --serial <serial>
pocketdeploy mcp                 # servidor MCP por stdio (o pocketdeploy-mcp)
\`\`\`

## Gateway HTTP

Token en \`$XDG_CONFIG_HOME/pocketdeploy/config.json\` o \`pocketdeploy token\`.
Rutas principales:

- \`GET /api/projects\`, \`GET /api/projects/:id\`
- \`GET|POST /api/projects/:id/builds\`
- \`GET /api/projects/:id/devices\`
- \`POST /api/projects/:id/devices/:serial/install\`
- \`POST /api/projects/:id/devices/:serial/launch\`
- \`GET|POST /api/devices/:serial/{screenshot,doctor,logcat}\`
- \`GET /apk/:buildId?project=:id\`, \`GET /qr/:buildId.svg?project=:id\`

Sin \`/api/projects\`, las rutas antiguas \`/api/builds\` y \`/api/devices\` usan
\`--project\` o el primer proyecto.

## MCP

\`pocketdeploy mcp\` (o \`pocketdeploy-mcp\`) expone por stdio:
\`list_projects\`, \`get_project\`, \`list_builds\`, \`get_build\`,
\`register_build\`, \`latest_build\`, \`prune_builds\`, \`list_devices\`,
\`install_build\`, \`launch\`, \`screenshot\`, \`logcat\`, \`doctor\`, \`qr\`.
Respeta \`cwd\`, \`--project\` y \`--data-dir\`; stdout es solo JSON-RPC.

## Errores

Salida JSON: \`{ "ok": true, "data": ... }\` o
\`{ "ok": false, "error": { "code", "message", "detail" } }\`.
Códigos: \`PROJECT_REQUIRED\`, \`PROJECT_NOT_FOUND\`, \`BUILD_NOT_FOUND\`,
\`BUILD_AMBIGUOUS\`, \`INSTALL_CHECKS_FAILED\`, \`INSTALL_FAILED\`,
\`PACKAGE_REQUIRED\`, \`ADB_NOT_FOUND\`, \`UNAUTHORIZED\`.

No uses Docker ni root. Instala un solo dispositivo a la vez salvo confirmación.
`;

fs.writeFileSync(path.join(out, 'AGENTS.md'), contract, 'utf8');
fs.writeFileSync(path.join(out, 'VERSION'), `${version}\n`, 'utf8');
fs.chmodSync(path.join(out, 'bin', 'pocketdeploy.js'), 0o755);
if (fs.existsSync(path.join(out, 'bin', 'pocketdeploy-mcp.js'))) {
  fs.chmodSync(path.join(out, 'bin', 'pocketdeploy-mcp.js'), 0o755);
}

process.stdout.write(`dist listo: ${out}\n`);
