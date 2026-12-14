# AGENTS.md

Contexto e instrucciones para agentes que trabajen en PocketDeploy.

## Objetivo

PocketDeploy es un gestor local de paquetes y actualizaciones Android. Corre en
la PC, indexa APK, sirve descargas por LAN y opera el teléfono por ADB. No usa
Docker, nube, root ni servicios externos.

## Estado

El estado vigente, la fase activa y el histórico viven en
[`docs/phases.md`](docs/phases.md). No repitas el estado de las fases aquí.

## Mapa de contexto

| Necesitas | Lee | Skill / comando |
| --- | --- | --- |
| Nueva funcionalidad o cambio grande | `docs/README.md` | `/nueva-funcionalidad` |
| Arquitectura, límites y decisiones | `docs/architecture/overview.md` | `pocketdeploy-core` |
| Gateway multi-proyecto y datos por proyecto | `docs/architecture/overview.md`, `docs/architecture/integration.md` | `pocketdeploy-core` |
| CLI y API HTTP | `docs/architecture/cli.md`, `docs/architecture/server.md` | `pocketdeploy-core` |
| Metadatos, versionCode, firma y ABI | `docs/architecture/apk.md` | `pocketdeploy-core` |
| ADB, dispositivos y MIUI | `docs/architecture/devices.md` | `pocketdeploy-adb` |
| LAN, QR, web y PWA | `docs/architecture/network.md` | `pocketdeploy-web` |
| Seguridad y token | `docs/architecture/security.md` | `pocketdeploy-core` |
| Integración con proyectos | `docs/architecture/integration.md` | — |
| Diseño de la web | `docs/design/AGENTS.md`, `docs/design/overview.md` | `pocketdeploy-web` |
| Verificación y cierre | `docs/README.md` | `/verificar`, `/cerrar-fase` |
| Auditar documentación | `docs/README.md` | `/docs-audit` |
| Histórico de fases | `docs/legacy/AGENTS.md` | — |

## Reglas globales

- **Alcance:** PC + LAN. Nada de Docker, nube, root, Device Owner ni saltos de
  permisos en el camino crítico.
- **Servidor:** Node 22, sin framework. Solo built-ins y dependencias mínimas
  justificadas (por ejemplo, un generador de QR).
- **Red:** el servidor escucha en la LAN con token. No hardcodees IPs; detecta
  la interfaz activa y excluye `docker`, `virbr` y loops.
- **Multi-proyecto:** no asumas un paquete, una app ni una carpeta. Todo se
  identifica por `package` y se filtra por `serial`; el registro convive con
  varios proyectos y cada dispositivo recuerda su último paquete.
- **Datos en el proyecto:** el manifiesto `.devtools/project.json` se versiona
  en el proyecto; builds y último paquete viven en `.devtools/local/pocketdeploy/`
  (fuera de Git). El índice XDG es reconstruible. Nunca guardes datos de
  proyectos reales en `data/` del repo de PocketDeploy.
- **Gateway y dist:** `pocketdeploy serve` sirve todos los proyectos
  registrados; `npm run dist` genera `dist/pocketdeploy/` con un `AGENTS.md`
  corto para agentes. `--data-dir` es solo compatibilidad legada.
- **APK:** la metadata se lee del APK (`aapt`) y se verifica con SHA-256. El
  nombre del archivo es una pista, no la fuente de verdad.
- **Actualizaciones:** avisa si el `versionCode` no sube o si cambia la firma.
  Nunca instales sin comprobar la compatibilidad de ABI y paquete.
- **ADB:** un dispositivo a la vez por defecto. Selecciona con `--serial`; no
  actúes sobre varios sin confirmación explícita.
- **MIUI:** el doctor explica y, como máximo, pulsa el diálogo visible de
  instalación. No automatices permisos, no uses root y no prometas instalación
  silenciosa.
- **Datos:** `data/` no se versiona. Los builds se pueden podar; no borres nada
  sin confirmación. Los logs nunca imprimen el token.
- **Cambios visibles:** actualiza README, docs, pruebas y la fase en el mismo
  cambio.
- **Lectura:** por secciones. No leas `docs/legacy/*` completos; empieza por su
  `**Resumen:**`.
- **Reglas de área:** `docs/design/AGENTS.md` y `docs/legacy/AGENTS.md`.

## Verificación

Antes de cerrar o entregar:

```bash
npm run docs:audit
npm test
```

El smoke test del MVP es: `add`, `serve`, abrir la web, escanear el QR y
`install` en un dispositivo desbloqueado. No cierres una fase con la auditoría,
las pruebas o el smoke test en rojo.

El índice completo vive en [`docs/README.md`](docs/README.md).
