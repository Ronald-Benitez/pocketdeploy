# Plan de fases

**Cuándo leer:** al consultar el estado vigente, la fase activa o el resumen
histórico de PocketDeploy.
**Resumen:** estado de las fases, fase activa y enlaces al plan y a la
arquitectura. Las reglas no viven aquí.
**Secciones:** Estado · Fase activa · Resultados Fase 5–0 · Resumen histórico ·
Decisiones.

**Última actualización:** 2026-12-14

## Estado

| Fase | Estado | Fecha |
| --- | --- | --- |
| Fase 0 — Base documental y contrato | ✅ Finalizada | 2026-12-09 |
| Fase 1 — MVP de distribución | ✅ Finalizada | 2026-12-09 |
| Fase 1.1 — Agnosticismo multi-proyecto | ✅ Finalizada | 2026-12-09 |
| Fase 2 — Proyecto, gateway y datos por proyecto | ✅ Finalizada | 2026-12-14 |
| Fase 3 — MIUI y operación robusta | ✅ Finalizada | 2026-12-14 |
| Fase 4 — Integración con agentes y MCP opcional | ✅ Finalizada | 2026-12-14 |
| Fase 5 — PWA, companion y OTA opcional | ✅ Finalizada | 2026-12-14 |

## Fase activa

No hay fase activa. Todas las fases planificadas están finalizadas. El detalle
de la Fase 1 vive en
[`legacy/fase-01-mvp-distribucion.md`](legacy/fase-01-mvp-distribucion.md).

## Resultado Fase 5

- PWA instalable en `/m`: manifest (`start_url: /m`), iconos 192/512 normal y
  maskable, `theme-color` y botón **Instalar app** con
  `beforeinstallprompt`.
- `/sw.js` cachea solo shell estático y `offline.html`; nunca `/api/`, `/apk/`
  ni `/qr/`. `/manifest.webmanifest`, `/sw.js`, `/offline.html` e `/icons/*` son
  públicos; `/m` sigue con token/cookie.
- Companion Android y OTA quedan opcionales no adoptados, fuera del camino
  crítico.
- Verificación: 37 pruebas, `docs:audit` y `dist` en verde.

## Resultado Fase 4

- Servidor MCP por stdio (`pocketdeploy mcp` / `pocketdeploy-mcp`) con JSON-RPC
  2.0 por líneas, sin dependencias nuevas; respeta cwd, `--project` y
  `--data-dir`.
- 14 herramientas: `list_projects`, `get_project`, `list_builds`, `get_build`,
  `register_build`, `latest_build`, `prune_builds`, `list_devices`,
  `install_build`, `launch`, `screenshot`, `logcat`, `doctor`, `qr`.
- `install_build` reutiliza comprobaciones, diagnóstico accionable,
  verificación de paquete/versión, `dryRun`, `force` y `autoAccept`; los errores
  devuelven `isError: true` con código y datos.
- `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list` y
  `prompts/list`; protocolo y contrato en dist/AGENTS.md.
- Verificación: 36 pruebas, `docs:audit` y `dist` en verde.

## Resultado Fase 3

- Diagnóstico de fallos de instalación en CLI/API/web con códigos accionables:
  `MIUI_USER_RESTRICTED`, `SIGNATURE_MISMATCH`, `VERSION_DOWNGRADE`,
  `INSUFFICIENT_STORAGE`, `ALREADY_EXISTS`, `INSTALL_TIMEOUT` e
  `INSTALL_FAILED`, con recomendación y pasos.
- Verificación post-instalación de paquete y `versionCode`; aviso explícito si
  `adb` reporta éxito pero el paquete/versión no coincide.
- Auto-aceptado robusto: contadores de taps, fallos de tap, lecturas UI y
  timeout; botón **Instalar (auto)** en la web para dispositivos MIUI.
- Doctor ampliado: versión de `adb`, depuración USB, confirmación ADB de MIUI
  (`adb_install_need_confirm`), estado de pantalla (encendida/bloqueada), espacio
  y compatibilidad del build.
- Verificación: 35 pruebas, `docs:audit` y `dist` en verde.

## Resultado Fase 2

- Manifiesto `.devtools/project.json` compartido y descubrimiento desde el cwd;
  estado de builds y último paquete por dispositivo en `.devtools/local/pocketdeploy/`
  (fuera de Git).
- Índice de proyectos en XDG y config/token del gateway fuera de Git.
- Gateway multi-proyecto con `/api/projects`, `/api/projects/:id/...` y
  compatibilidad con rutas antiguas; web con selector de proyecto.
- CLI `project init|add|list|show|remove`, `--project`, estado JSON por
  proyecto y modo legado `--data-dir`.
- `npm run dist` genera `dist/pocketdeploy/` con `AGENTS.md` corto para agentes.
- Verificación: 32 pruebas, `docs:audit`, smoke de proyecto y dry-run real.

## Resultado Fase 1.1

- Sin acoplamiento a PocketTool; descarga por paquete o `app`.
- `lastPackages[serial]` recuerda el último paquete por dispositivo;
  `install --latest`, `launch` y `/api/devices` lo prefieren al fallback global.
- Docs y ejemplos generalizados con contrato `package`/`serial`.
- Verificación: 30 pruebas y auditoría documental en verde.

## Resultado Fase 1

- CLI completa del MVP: registro, lista, serve, watcher, dispositivos,
  instalación, lanzamiento, captura, logs, doctor, QR, prune y token.
- Metadatos desde `aapt`/`apksigner`, SHA-256 y fallback al nombre; servidor con
  token, panel, página móvil y QR por build.
- Smoke test `vc84` por USB y descarga por QR confirmados; 28 pruebas y docs
  audit en verde.

## Resultado Fase 0

- Estructura documental, contrato, índice, skills, comandos y auditoría de
  documentación con presupuestos.
- Decisiones: servidor en la PC, CLI primero, teléfono por navegador/PWA, QR
  personal y confirmación manual al instalar.

## Resumen histórico

La documentación nace de las decisiones tomadas al revisar el flujo de PocketTool:
Penpot y el emulador consumían RAM, el APK se movía por WhatsApp y MIUI bloqueaba
la instalación desatendida. PocketDeploy separa el problema de distribución del
problema de diseño y lo resuelve con un servidor local, ADB y QR.

## Decisiones

- Arquitectura y límites: [`architecture/overview.md`](architecture/overview.md).
- Contrato de la web: [`design/overview.md`](design/overview.md).
- Detalle de la Fase 1: [`legacy/fase-01-mvp-distribucion.md`](legacy/fase-01-mvp-distribucion.md).
- Reglas globales: [`../AGENTS.md`](../AGENTS.md).
