# Servidor y API

**Cuándo leer:** al añadir o cambiar un endpoint, la autenticación, el registro,
la web o el ciclo de vida del servidor.
**Resumen:** un servidor HTTP de Node, sin framework, que expone la misma
información que la CLI, sirve la web y entrega APK por LAN con token.
**Secciones:** Ciclo de vida · Configuración · Endpoints · Autenticación ·
Registro · Errores · Concurrencia · Límites.

## Ciclo de vida

1. `pocketdeploy serve` carga `data/config.json` y `data/builds.json`.
2. Escucha en `--host`/`--port`; por defecto `0.0.0.0:8787`.
3. Detecta la IP de LAN y la muestra junto al QR de acceso.
4. Sirve la web, la API y las descargas.
5. `Ctrl+C` cierra sin corromper el registro: las escrituras son atómicas.

## Configuración

`data/config.json` (no versionado):

```json
{
  "port": 8787,
  "host": "0.0.0.0",
  "token": "<aleatorio>",
  "defaultChannel": "dev",
  "lastPackage": "com.ejemplo.app",
  "lastPackages": {
    "<serial>": "com.ejemplo.app"
  }
}
```

- El token se genera en el primer arranque.
- `lastPackages` guarda el último paquete instalado por dispositivo para que
  varios proyectos convivan sin ambigüedad; `lastPackage` es solo el fallback
  global.
- `pocketdeploy serve --port 9000` no reescribe la configuración; solo aplica a
  esa ejecución.
- La rotación de token es explícita: `pocketdeploy token --rotate`.
- No se guardan rutas absolutas de APK en la configuración.

## Endpoints

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/` | Panel de escritorio |
| `GET` | `/m` | Página móvil de descargas |
| `GET` | `/api/config` | Configuración pública (sin token) |
| `GET` | `/api/builds` | Listado filtrable |
| `POST` | `/api/builds` | Registrar build (token) |
| `GET` | `/api/builds/:id` | Detalle |
| `GET` | `/apk/:id` | Descarga del APK |
| `GET` | `/qr/:id.svg` | QR del build |
| `GET` | `/latest` | Última build compatible |
| `GET` | `/api/devices` | Dispositivos conectados |
| `POST` | `/api/devices/:serial/install` | Instalar build |
| `POST` | `/api/devices/:serial/launch` | Lanzar app |
| `GET` | `/api/devices/:serial/screenshot` | PNG |
| `GET` | `/api/devices/:serial/logcat` | Logs |
| `POST` | `/api/devices/:serial/doctor` | Diagnóstico |
| `GET` | `/health` | Estado del servidor |

Filtros de `/api/builds` y `/latest`: `package`, `abi`, `channel`, `limit`.
`/api/devices` acepta `?package=`; sin él usa el último paquete de cada
dispositivo (`lastPackages[serial]`) y, como fallback, el último build global.
`install` sin `buildId` y `launch` sin `package` usan el mismo criterio por
dispositivo.

## Autenticación

- El servidor es de LAN, pero exige token.
- El QR y la página móvil incluyen el token en la URL; el servidor lo cambia por
  una cookie `HttpOnly` en la primera visita.
- Las escrituras (`POST`) exigen token válido.
- Las descargas exigen token o cookie; no hay listado anónimo de builds.
- El token nunca se imprime en logs ni se incluye en errores.
- Si el token se filtra, rotarlo invalida enlaces antiguos.

## Registro

`data/builds.json` es un objeto con `schema`, `updatedAt` y `builds`. Cada build:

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
