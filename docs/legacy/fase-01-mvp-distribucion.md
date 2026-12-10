# Fase 1 — MVP de distribución

**Cuándo leer:** al implementar o revisar el MVP de distribución.
**Resumen:** construir el primer PocketDeploy usable: registrar APK, servirlos
por LAN con QR, instalar en el teléfono USB por ADB y diagnosticar MIUI. Sin
Docker, sin app Android y sin nube.
**Estado:** ✅ Finalizada · **Fecha:** 2026-12-09
**Leer solo si:** necesitas el detalle del MVP de distribución.
**Relacionado:** [`../phases.md`](../phases.md) · [`README.md`](README.md) ·
[`../architecture/overview.md`](../architecture/overview.md).
**Secciones:** Decisión · Alcance · Entregables · Implementación · Resultado ·
Modelo de datos · CLI · API · Web · ADB y MIUI · Integración · Pruebas ·
Criterios de aceptación · Riesgos · Fuera de alcance.

## Secciones

- Decisión.
- Alcance.
- Entregables.
- Implementación.
- Resultado.
- Modelo de datos.
- CLI.
- API.
- Web.
- ADB y MIUI.
- Integración.
- Pruebas.
- Criterios de aceptación.
- Riesgos.
- Fuera de alcance.

## Decisión

El MVP corre en la PC y usa la CLI como interfaz principal. El teléfono personal
solo abre el navegador. La instalación por USB es desatendida cuando el teléfono
está configurado; si MIUI pide confirmación, el doctor guía y el auto-aceptado es
opcional.

## Alcance

- Registrar APK de `dist/apk-local` y de una ruta arbitraria.
- Extraer metadatos con `aapt` y fallback al nombre.
- Servir una web de escritorio y una página móvil.
- Generar QR por build y por página móvil.
- Listar dispositivos y operar uno a la vez.
- Instalar, lanzar, capturar y leer logs.
- Diagnosticar MIUI.
- Emitir salida `--json` estable.

## Entregables

1. `bin/pocketdeploy.js` con los comandos del MVP.
2. `src/registry.js`, `src/apk.js`, `src/adb.js`, `src/miui.js`, `src/net.js`.
3. `src/server.js` y `web/` (escritorio + móvil).
4. `data/` con configuración y registro, fuera de git.
5. Pruebas unitarias y un `adb` simulado.
6. README actualizado con el flujo real.
7. Smoke test documentado con el POCO y un teléfono por QR.

## Implementación

Estado al 2026-12-09:

- [x] `bin/pocketdeploy.js` y `src/cli.js` con todos los comandos del MVP.
- [x] Registro atómico con deduplicación por SHA-256, filtros y `prune`.
- [x] Metadatos con `aapt`/`apksigner`, fallback al nombre y avisos.
- [x] Servidor HTTP con token, cookies, API, estáticos, QR y descarga.
- [x] Web de escritorio y página móvil en HTML/CSS/JS puro.
- [x] ADB: dispositivos, doctor, instalación, lanzamiento, captura y logs.
- [x] `install --dry-run` con comprobación de paquete, versión y ABI.
- [x] 28 pruebas unitarias y de integración.
- [x] Instalación real en el POCO con la pantalla desbloqueada.
- [x] Descarga por QR desde el teléfono personal.
- [x] Cierre de la fase y archivado del plan.

## Resultado

- `vc84` instalado por USB en el POCO (`e6194ac1`), lanzado y capturado con
  `shot`; `logcat` accesible con `logs`.
- Descarga e instalación por QR confirmada por el usuario en el teléfono
  personal.
- `doctor`, `--dry-run`, servidor con token, panel y página móvil verificados.
- Hallazgo ajeno al gestor: PocketTool `vc84` abre con pantalla blanca. Los logs
  muestran `ReactNativeJS: Running "main"` sin excepción fatal; se registra como
  defecto de PocketTool, no de PocketDeploy.
- Repositorio limpio, 28 pruebas en verde y auditoría documental en verde.

## Modelo de datos

`data/builds.json`:

```json
{
  "schema": 1,
  "updatedAt": "2026-12-09T18:39:00Z",
  "builds": [
    {
      "id": "a1b2c3d4",
      "package": "com.empanada.PoketTool",
      "versionName": "4.1.0",
      "versionCode": 84,
      "abi": "arm64-v8a",
      "size": 54255335,
      "sha256": "…",
      "signature": "…",
      "path": "…",
      "channel": "dev",
      "notes": "…",
      "createdAt": "…"
    }
  ]
}
```

- `schema` permite migraciones futuras.
- `id` corto derivado del SHA-256.
- `path` es la ruta del APK original; `--copy` usa `data/apks/`.
- El registro se escribe con archivo temporal + `rename`.

## CLI

Comandos mínimos:

```bash
pocketdeploy add <apk> [--notes "..."] [--channel dev] [--abi ...]
pocketdeploy list [--package ...] [--abi ...] [--json]
pocketdeploy serve [--port 8787] [--host 0.0.0.0]
pocketdeploy watch <dir>
pocketdeploy devices [--json]
pocketdeploy install <id|--latest> [--serial ...] [--auto-accept]
pocketdeploy launch [--serial ...]
pocketdeploy shot [--serial ...] [--out ...]
pocketdeploy logs [--serial ...] [--lines 200]
pocketdeploy doctor [--serial ...]
pocketdeploy qr <id>
pocketdeploy prune [--force]
```

- `install`, `launch`, `shot`, `logs` y `doctor` comparten el módulo ADB.
- `--json` no imprime texto humano.
- Los errores llevan código estable.

## API

Endpoints del MVP descritos en
[`../architecture/server.md`](../architecture/server.md):

- builds y descarga;
- QR;
- dispositivos e install/launch/screenshot/logcat;
- doctor;
- health.

La web usa la misma API; no hay rutas privilegiadas.

## Web

- Panel de escritorio con tabla de builds, dispositivos y QR.
- Página móvil `/m` con descarga y notas.
- Sin framework; HTML, CSS y módulos JS.
- Tokens CSS y estados vacío/carga/error.
- La página móvil funciona en un teléfono real antes de cerrar la fase.

## ADB y MIUI

- Descubrimiento con `adb devices -l`.
- Propiedades del dispositivo y versión instalada.
- Instalación con comprobación de paquete, `versionCode` y ABI.
- Doctor con `OK/WARN/FAIL` y pasos accionables.
- Auto-aceptado opcional con `uiautomator dump` + `input tap`.
- No root, no Device Owner, no saltos de permisos.

## Integración

- `add` acepta la salida de `apk-local`.
- `watch` indexa `dist/apk-local` sin tocar PocketTool.
- Se documenta el flag futuro `apk-local --publish`.
- No se modifica PocketTool en esta fase salvo documentación de uso.

## Pruebas

- Unitarias: parseo de nombre, deduplicación, `versionCode`, ABI, QR, registro.
- Integración: servidor con `fetch` y un registro temporal.
- ADB simulado: un script `fake-adb` en `test/fixtures/`.
- Smoke test real: POCO por USB y teléfono personal por QR.
- `npm run docs:audit` en verde.

## Criterios de aceptación

- [ ] `pocketdeploy add` registra un APK y muestra su ficha.
- [ ] `pocketdeploy serve` publica la web y el QR en la LAN.
- [ ] El teléfono personal descarga el APK y lo instala con un toque.
- [ ] `pocketdeploy install --serial <serial> --latest` instala en el POCO.
- [ ] `pocketdeploy doctor` explica el estado de MIUI.
- [ ] `shot` y `logs` funcionan con el teléfono conectado.
- [ ] `--json` es estable y no mezcla texto humano.
- [ ] No se requiere Docker, nube ni app Android.
- [ ] La documentación y la auditoría están al día.

## Riesgos

- **MIUI cambia el diálogo:** el doctor debe ser la fuente de verdad y el
  auto-aceptado, opcional.
- **Chrome bloquea la descarga HTTP:** documentar el paso extra; no prometer un
  toque universal.
- **`aapt` ausente:** fallback visible y advertencia.
- **APK grande:** 54 MB por build; la LAN debe soportarlo. No se copia por
  defecto.
- **Firma distinta:** advertencia clara; no instalar a ciegas.
- **Dos dispositivos:** exigir `--serial`.

## Fuera de alcance

- Compilar APK.
- Subir APK desde el teléfono.
- App Android companion.
- Device Owner, Shizuku o instalación silenciosa.
- MCP (se añade en la Fase 3).
- HTTPS local.
- Multiusuario.
