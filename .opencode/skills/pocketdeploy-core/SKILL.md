---
name: pocketdeploy-core
description: Implementa y mantiene el núcleo de PocketDeploy (registro, APK, CLI, servidor y API). Úsala para añadir comandos o endpoints, cambiar metadatos, tocar el registro o revisar invariantes.
---

# PocketDeploy Core

## Invariantes

- La CLI funciona sin el servidor; el servidor no contiene reglas que la CLI no
  pueda ejecutar.
- La web y la CLI leen el mismo registro y la misma API.
- `data/` no se versiona; las escrituras son atómicas.
- El APK es la fuente de verdad de sus metadatos.
- Los errores llevan código estable y causa real.
- Nunca se instala en varios dispositivos sin confirmación.

## Añadir un comando

1. Define el comando en `docs/architecture/cli.md`.
2. Implementa en `bin/pocketdeploy.js` y delega la lógica en `src/`.
3. Añade `--json` si el resultado es útil para agentes.
4. Define códigos de salida y errores.
5. Prueba el camino feliz y al menos un fallo.
6. Actualiza README, docs y el plan de la fase.

## Añadir un endpoint

1. Documenta ruta, método, parámetros y errores en `server.md`.
2. Reutiliza el módulo que usa la CLI; no dupliques lógica.
3. Exige token en escrituras y descargas.
4. Devuelve JSON con `error.code`, `message` y `detail`.
5. Prueba con `fetch` contra un registro temporal.
6. Actualiza la web si la consume.

## Registro

- `schema` versionado.
- `id` corto derivado del SHA-256.
- Deduplicación por SHA-256.
- Escritura atómica: temporal + `rename`.
- `prune` explícito; nunca borra por sorpresa.
- Si el JSON está corrupto, conserva `.bak` y falla claro.

## Metadatos

- `aapt` primero; fallback al nombre con `metadataSource`.
- `versionCode` entero creciente.
- ABI normalizada (`arm64-v8a`, `x86_64`, `universal`, `unknown`).
- Firma: huella del certificado, nunca la clave privada.
- No inventes valores si falta un dato.

## Errores

- Código de salida: 0 éxito, 1 uso, 2 entorno, 3 instalación, 4 red.
- Mensaje humano breve + detalle real.
- En `--json`: `{ ok, data, warnings }` o `{ ok: false, error }`.
- No uses “la acción no se pudo completar”.

## Pruebas

- Unitarias para parseo, registro y compatibilidad.
- Integración para servidor y API.
- `fake-adb` para no depender del teléfono.
- Smoke test manual documentado en la fase.

## Referencias

- `docs/architecture/overview.md`
- `docs/architecture/cli.md`
- `docs/architecture/server.md`
- `docs/architecture/apk.md`
