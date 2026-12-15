# Servidor y API

**Cuándo leer:** al añadir o cambiar un endpoint, la autenticación, el registro,
la web o el ciclo de vida del servidor.
**Resumen:** un servidor HTTP de Node, sin framework, que expone la misma
información que la CLI, sirve la web y entrega APK por LAN con token.
**Secciones:** Ciclo de vida · Configuración · Endpoints · Autenticación ·
Registro · Errores · Concurrencia · Límites.

## Ciclo de vida

1. `pocketdeploy serve` carga `$XDG_CONFIG_HOME/pocketdeploy/config.json` y los
   proyectos registrados (cada uno con su estado en
   `.devtools/local/pocketdeploy/`).
2. Escucha en `--host`/`--port`; por defecto `0.0.0.0:8787`.
3. Detecta la IP de LAN y la muestra junto al QR de acceso.
4. Sirve la web, la API y las descargas con rutas por proyecto.
5. `Ctrl+C` cierra sin corromper el registro: las escrituras son atómicas.

## Configuración

`$XDG_CONFIG_HOME/pocketdeploy/config.json` (no versionado):

```json
{
  "port": 8787,
  "host": "0.0.0.0",
  "token": "<aleatorio>",
  "defaultChannel": "dev"
}
```

- El token se genera en el primer arranque.
- Cada proyecto guarda `lastPackages[serial]` y `lastPackage` en su
  `state.json` local; el gateway no mezcla estado entre proyectos.
- `pocketdeploy serve --port 9000` no reescribe la configuración; solo aplica a
  esa ejecución.
- La rotación de token es explícita: `pocketdeploy token --rotate`.
- No se guardan rutas absolutas de APK en la configuración.
- `--data-dir <dir>` mantiene el modo legado con `config.json` y `builds.json`
  en esa carpeta.

## Endpoints

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/` | Panel de escritorio |
| `GET` | `/m` | Página móvil de descargas |
| `GET` | `/api/config` | Configuración pública (sin token) |
Rutas scoped por proyecto (recomendadas):

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/api/projects` | Proyectos registrados |
| `GET` | `/api/projects/:id` | Detalle y estado del proyecto |
| `GET` | `/api/projects/:id/builds` | Listado filtrable |
| `POST` | `/api/projects/:id/builds` | Registrar build (token) |
| `GET` | `/api/projects/:id/builds/:buildId` | Detalle |
| `GET` | `/api/projects/:id/apk/:buildId` | Descarga del APK |
| `GET` | `/api/projects/:id/qr/:buildId.svg` | QR del build |
| `GET` | `/api/projects/:id/latest` | Última build compatible |
| `GET` | `/api/projects/:id/devices` | Dispositivos conectados |
| `POST` | `/api/projects/:id/devices/:serial/install` | Instalar build |
| `POST` | `/api/projects/:id/devices/:serial/launch` | Lanzar app |
| `GET` | `/api/projects/:id/devices/:serial/screenshot` | PNG |
| `GET` | `/api/projects/:id/devices/:serial/logcat` | Logs |
| `POST` | `/api/projects/:id/devices/:serial/doctor` | Diagnóstico |

Rutas públicas sin token (shell/PWA): `/styles.css`, `/app.js`, `/mobile.js`,
`/manifest.webmanifest`, `/sw.js`, `/offline.html`, `/icons/*`. `/` y `/m`
redirigen canjeando `?t=<token>` por cookie; el resto de `/api/...` y las
descargas exigen autorización.

Rutas de compatibilidad (usan `?project=` o el primer proyecto):
`/`, `/m`, `/api/config`, `/api/builds`, `/api/builds/:id`, `/apk/:id`,
`/qr/:id.svg`, `/latest`, `/api/devices`, `/api/devices/:serial/*`.

Filtros de `/api/builds` y `/latest`: `package`, `abi`, `channel`, `limit`.
`/api/devices` acepta `?package=`; sin él usa el último paquete de cada
dispositivo (`lastPackages[serial]`) y, como fallback, el último del proyecto.
`install` sin `buildId` y `launch` sin `package` usan el mismo criterio por
dispositivo. `POST /api/builds` sin proyecto usa el primer proyecto o
`?project=`/`body.project`.

## Autenticación

- El servidor es de LAN, pero exige token.
- El QR y la página móvil incluyen el token en la URL; el servidor lo cambia por
  una cookie `HttpOnly` en la primera visita.
- Las escrituras (`POST`) exigen token válido.
- Las descargas exigen token o cookie; no hay listado anónimo de builds.
- El token nunca se imprime en logs ni se incluye en errores.
- Si el token se filtra, rotarlo invalida enlaces antiguos.

## Registro

El registro de cada proyecto vive en
`<proyecto>/.devtools/local/pocketdeploy/builds.json` (fuera de Git). Es un
objeto con `schema`, `updatedAt` y `builds`. El último paquete instalado por
dispositivo vive en `state.json` del mismo directorio. `data/builds.json` solo
se usa en modo legado `--data-dir`. Cada build:

```json
{
  "id": "a1b2c3d4",
  "package": "com.ejemplo.app",
  "versionName": "4.1.0",
  "versionCode": 84,
  "abi": "arm64-v8a",
  "size": 54255335,
  "sha256": "…",
  "path": "/ruta/al/apk",
  "channel": "dev",
  "notes": "…",
  "createdAt": "2026-12-09T18:39:00Z"
}
```

- El `id` es corto y estable; se deriva del SHA-256.
- La ruta es la del APK original; `prune` elimina entradas cuyo archivo ya no
  existe.
- `add` es idempotente por `sha256`.
- La web y la CLI leen el mismo registro.

## Errores

Formato JSON:

```json
{ "error": { "code": "APK_NOT_FOUND", "message": "…", "detail": "…" } }
```

- Códigos estables en mayúsculas.
- `400` validación, `401` token, `404` no encontrado, `409` conflicto,
  `422` APK inválido, `500` error interno.
- Nunca se devuelve un stack al cliente; el detalle va al log local.
- La web muestra el mensaje y el código, no un texto genérico.

## Concurrencia

- Un único proceso escribe `builds.json`.
- Cada escritura usa archivo temporal + `rename` atómico.
- Si el archivo está corrupto, el servidor conserva una copia `.bak` y falla con
  un mensaje claro; no lo sobrescribe a ciegas.
- `POST /api/builds` y `add` comparten el mismo módulo de registro.

## Límites

- Sin base de datos: el registro debe mantenerse pequeño; `prune` y filtros
  evitan crecer sin control.
- Sin TLS: es una red local de desarrollo. No exponer el puerto a Internet.
- Sin autenticación multiusuario: un token compartido para el dueño y sus
  dispositivos.
- Sin subida de APK por la web en el MVP; el APK se registra desde la PC.
