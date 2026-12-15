# PocketDeploy

Gestor local de paquetes y actualizaciones Android para la PC. Indexa los APK
que produce un proyecto, calcula sus metadatos, los sirve por LAN con QR y opera
el teléfono por ADB: instala, lanza, captura pantalla y lee logs.

PocketDeploy es agnóstico: convive con varios proyectos y paquetes en el mismo
gateway, y cada proyecto conserva sus propios datos. No usa Docker, nube, root
ni servicios externos.

## Qué problemas resuelve

- **Instalar por USB una y otra vez:** `pocketdeploy install` llama a `adb`,
  comprueba paquete, ABI, firma y `versionCode` antes de tocar el teléfono.
- **Pasar APK por mensajería:** el servidor local publica cada build con QR y
  página móvil; el teléfono personal descarga por Wi-Fi y confirma la
  instalación con un toque.
- **MIUI denegando instalaciones:** `doctor` detecta `INSTALL_FAILED_USER_RESTRICTED`
  y explica cómo habilitar la instalación por USB; el auto-aceptado del diálogo
  visible es opcional y nunca usa root.
- **Varios proyectos mezclados:** el registro y el gateway distinguen proyectos,
  paquetes y dispositivos; cada dispositivo recuerda su último paquete por
  proyecto.
- **Datos de proyectos dentro de la herramienta:** el estado de máquina vive en
  el proyecto (`.devtools/local/`) o en XDG, nunca en el repo de PocketDeploy.
- **Agentes con poco contexto:** el CLI acepta `--json`, descubre el proyecto
  desde la carpeta actual y se distribuye como `dist/` ejecutable con un
  contrato corto para agentes.

## Arquitectura

```text
Proyecto conectado                          PocketDeploy (PC)
┌──────────────────────────────┐            ┌─────────────────────────────┐
│ .devtools/project.json       │  manifiesto│ CLI pocketdeploy            │
│ .devtools/local/pocketdeploy │◀──────────▶│ Gateway HTTP :8787          │
│ dist/apk-local/*.apk         │            │ Web escritorio / móvil / QR │
│ design/boardlab/ (opcional)  │            │ ADB + doctor MIUI           │
└──────────────────────────────┘            └──────────────┬──────────────┘
                                                           │ USB / LAN
                                                    teléfono Android
```

- **Manifiesto compartido:** `.devtools/project.json` declara el proyecto, sus
  carpetas de builds, paquetes y (si aplica) el workspace de BoardLab.
- **Estado por proyecto:** builds registrados y último paquete por dispositivo
  viven en `.devtools/local/pocketdeploy/` (ignorado por Git).
- **Índice reconstruible:** `$XDG_DATA_HOME/pocketdeploy/projects.json` solo
  apunta a los proyectos; se puede reconstruir con `project add`.
- **Configuración del gateway:** `$XDG_CONFIG_HOME/pocketdeploy/config.json`
  guarda puerto, host y token.
- **Modo legado:** `--data-dir <dir>` mantiene el comportamiento de una sola
  carpeta.

## Requisitos

- Node.js 22 o superior.
- `adb` del Android SDK en `PATH` para comandos de dispositivo.
- `aapt` y `apksigner` opcionales: si faltan, se usan el nombre del archivo y
  avisos.
- Un teléfono Android con depuración USB; MIUI puede pedir confirmación manual.

## Instalación y build

```bash
npm install
npm link                 # opcional: deja `pocketdeploy` en PATH
npm test                 # pruebas unitarias e integración
npm run docs:audit       # presupuesto y enlaces documentales
npm run dist             # genera dist/pocketdeploy/ listo para agentes
```

`npm run dist` copia `bin/`, `src/`, `web/`, dependencias de producción y un
`AGENTS.md` corto. Se ejecuta desde cualquier carpeta:

```bash
node /ruta/a/pocketdeploy/dist/pocketdeploy/bin/pocketdeploy.js --version
```

`dist/` es un artefacto generado y no se versiona.

## Inicio rápido

Dentro de la carpeta del proyecto Android:

```bash
pocketdeploy project init --id mi-app --name "Mi App" --package com.ejemplo.app
pocketdeploy add dist/apk-local/MiApp-1.0.0-vc10-arm64-v8a.apk --notes "build"
pocketdeploy list
pocketdeploy serve --port 8787
```

En otra terminal:

```bash
pocketdeploy devices
pocketdeploy install --latest --serial <serial> --dry-run
pocketdeploy install --latest --serial <serial>
pocketdeploy launch --serial <serial>
pocketdeploy shot --serial <serial>
pocketdeploy logs --serial <serial> --lines 200
pocketdeploy doctor --serial <serial>
```

`serve` imprime la URL del panel, la página móvil y el token. El servidor exige
token en rutas de escritura y descarga.

### Proyectos

```bash
pocketdeploy project init [dir]        # crea .devtools/project.json
pocketdeploy project add <dir>         # registra un proyecto existente
pocketdeploy project list              # id, nombre, ruta
pocketdeploy project show [id]         # manifiesto, paquetes y estado
pocketdeploy project remove <id>       # quita del índice; no borra datos
```

El proyecto activo se resuelve así: `--project <id|ruta>`, luego el manifiesto
más cercano subiendo desde el cwd, luego el único proyecto registrado.

## Comandos

| Comando | Uso |
| --- | --- |
| `project` | Gestiona proyectos conectados |
| `add <apk>` | Registra un APK con metadatos, SHA-256 y notas |
| `list` | Lista builds; filtra por `--package`, `--abi`, `--channel` |
| `serve` | Levanta el gateway HTTP, panel web, página móvil y QR |
| `watch <dir>` | Indexa APK nuevos de una carpeta |
| `devices` | Lista dispositivos y la app del paquete elegido |
| `install <id>` / `--latest` | Instala con comprobaciones y `--dry-run` |
| `launch` | Lanza el último paquete del dispositivo o `--package` |
| `shot` | Captura PNG de la pantalla |
| `logs` | Lee `logcat` (`--lines`) |
| `doctor` | Diagnostica ADB y restricciones de MIUI |
| `qr <id>` | Muestra URL/QR de descarga |
| `prune` | Limpia builds inexistentes (`--force`, `--files`) |
| `token` | Muestra o rota el token del gateway (`--show`, `--rotate`) |
| `mcp` | Servidor MCP por stdio para agentes (`pocketdeploy-mcp`) |

Opciones globales: `--project <id|ruta>`, `--data-dir <dir>` (legado),
`--json`, `--help`, `--version`.

## Gateway HTTP

Rutas scoped por proyecto:

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/health` | Estado del servicio |
| `GET` | `/api/config` | Versión, URL LAN y proyectos públicos |
| `GET` | `/api/projects` | Proyectos con conteo de builds |
| `GET` | `/api/projects/:id` | Detalle, último paquete y estado |
| `GET` | `/api/projects/:id/builds` | Lista filtrable de builds |
| `POST` | `/api/projects/:id/builds` | Registra un APK |
| `GET` | `/api/projects/:id/builds/:buildId` | Detalle de build |
| `GET` | `/api/projects/:id/devices` | Dispositivos conectados |
| `POST` | `/api/projects/:id/devices/:serial/install` | Instala build |
| `POST` | `/api/projects/:id/devices/:serial/launch` | Lanza app |
| `GET` | `/api/projects/:id/devices/:serial/screenshot` | Captura PNG |
| `GET` | `/api/projects/:id/devices/:serial/logcat` | Logs |
| `POST` | `/api/projects/:id/devices/:serial/doctor` | Diagnóstico |
| `GET` | `/api/projects/:id/apk/:buildId` | Descarga APK |
| `GET` | `/api/projects/:id/qr/:buildId.svg` | QR de descarga |
| `GET` | `/api/projects/:id/latest` | Último build compatible |

Compatibilidad: sin `/api/projects/:id`, `/api/builds`, `/api/devices`,
`/apk/:id` y `/qr/:id.svg` usan el primer proyecto o `?project=<id>`. La
autenticación acepta `?t=<token>`, cabecera `Authorization: Bearer <token>` o
cookie tras abrir el panel.

## Uso por agentes

- El agente puede abrirse en la carpeta del proyecto Android; el CLI encuentra
  `.devtools/project.json` y no necesita entrar al repo de PocketDeploy.
- Usa `--json` para salida estable:
  `{ "ok": true, "data": ... }` o
  `{ "ok": false, "error": { "code", "message", "detail" } }`.
- `dist/pocketdeploy/AGENTS.md` resume comandos, endpoints, errores y reglas en
  pocas líneas.
- `install --latest` sin `--package` usa el último paquete de ese dispositivo en
  el proyecto activo; `--package` lo fuerza.
- No instales en varios dispositivos sin confirmación explícita.

## MCP (opcional)

PocketDeploy incluye un servidor MCP por stdio, sin dependencias nuevas:

```bash
pocketdeploy mcp
# o el alias
pocketdeploy-mcp --project mi-app
```

Configuración típica del cliente MCP:

```json
{
  "command": "node",
  "args": ["/ruta/a/pocketdeploy/dist/pocketdeploy/bin/pocketdeploy.js", "mcp"]
}
```

Herramientas: `list_projects`, `get_project`, `list_builds`, `get_build`,
`register_build`, `latest_build`, `prune_builds`, `list_devices`,
`install_build`, `launch`, `screenshot`, `logcat`, `doctor`, `qr`. Respeta
`cwd`, `--project` y `--data-dir`; habla JSON-RPC 2.0 por líneas y no mezcla
logs en stdout. `install_build` reutiliza comprobaciones, diagnóstico MIUI,
verificación, `dryRun`, `force` y `autoAccept`.

## PWA de descargas

La página móvil `/m` puede instalarse como PWA (acceso directo, sin APK):

- `manifest.webmanifest` con `start_url: /m`, iconos 192/512 y modo standalone.
- `sw.js` cachea solo el shell estático y `offline.html`; no cachea `/api/`,
  `/apk/`, `/qr/` ni respuestas autenticadas.
- Botón **Instalar app** cuando el navegador emite `beforeinstallprompt`.
- Manifest, service worker, offline e iconos son públicos; `/m` sigue pidiendo
  token/cookie. El APK se instala aparte con un toque.

## Seguridad y MIUI

- El servidor es de LAN y exige token; no lo expongas a Internet.
- Los APK de desarrollo suelen usar la clave debug de Expo; no sirven para
  publicar y deben conservar la misma firma para actualizar.
- En MIUI la instalación desatendida no está garantizada. Configura el teléfono
  una vez y, si hace falta, pulsa el diálogo visible. No hay root ni saltos de
  permisos.
- `pocketdeploy doctor` revisa versión de `adb`, depuración USB,
  `adb_install_need_confirm`, pantalla encendida/desbloqueada, espacio y
  compatibilidad. Ante un fallo, CLI/API/web devuelven diagnóstico accionable
  (`MIUI_USER_RESTRICTED`, `SIGNATURE_MISMATCH`, `VERSION_DOWNGRADE`, etc.).
- `install` verifica el paquete y `versionCode` después de `Success` y avisa si
  no coinciden. `--auto-accept` o el botón web **Instalar (auto)** (dispositivos
  MIUI) pulsan el diálogo visible y reportan taps/fallos/lecturas UI/timeout.
- Los logs no imprimen el token.

## Datos y Git

| Dato | Ubicación | ¿Git? |
| --- | --- | --- |
| Manifiesto del proyecto | `<proyecto>/.devtools/project.json` | Sí, del proyecto |
| Builds y último paquete | `<proyecto>/.devtools/local/pocketdeploy/` | No |
| APK | `<proyecto>/dist/...` | No |
| Índice de proyectos | `$XDG_DATA_HOME/pocketdeploy/projects.json` | No |
| Config y token | `$XDG_CONFIG_HOME/pocketdeploy/config.json` | No |

## Documentación

- [Índice y contrato documental](docs/README.md)
- [Estado e histórico de fases](docs/phases.md)
- [Arquitectura](docs/architecture/overview.md)
- [CLI](docs/architecture/cli.md)
- [Servidor y API](docs/architecture/server.md)
- [APK y metadatos](docs/architecture/apk.md)
- [Dispositivos, ADB y MIUI](docs/architecture/devices.md)
- [Red, QR y web](docs/architecture/network.md)
- [Seguridad](docs/architecture/security.md)
- [Integración con proyectos](docs/architecture/integration.md)
- [Diseño de la web](docs/design/overview.md)
- [Histórico](docs/legacy/README.md)

## Verificación

```bash
npm test
npm run docs:audit
npm run dist
node dist/pocketdeploy/bin/pocketdeploy.js --version
```

## Relación con otros proyectos

PocketDeploy es independiente. Cualquier app Android puede publicar sus builds;
PocketTool es el primer consumidor, no un requisito. La integración es por
archivos, CLI y HTTP, sin importar código de la app ni asumir su paquete.
BoardLab usa el mismo manifiesto `.devtools/project.json` para compartir el
contexto del proyecto sin acoplar ambos gateways.
