# Documentación de PocketDeploy

**Cuándo leer:** al buscar un documento vigente, el mapa de `docs/` o el
contrato de documentación.
**Resumen:** índice de la documentación vigente y reglas para mantenerla sin
duplicar reglas ni crear archivos gigantes.
**Secciones:** Contrato · Índice · Mantenimiento.

## Contrato

- **Una regla vive en una sola capa.** `AGENTS.md` raíz para lo que aplica
  siempre; `AGENTS.md` de área para una carpeta; skills para procedimientos;
  comandos para atajos; `docs/` para explicación y decisiones.
- **El estado no se repite.** Fases, fase activa e histórico viven solo en
  [`phases.md`](phases.md).
- **El código es la fuente de verdad.** La documentación describe el sistema y
  sus decisiones; si discrepan, gana el código hasta que exista un plan
  aprobado.
- **Los documentos largos empiezan con** `**Cuándo leer:**`, `**Resumen:**` y
  `**Secciones:**`.
- **Los enlaces son relativos** y deben resolver. No pegues inventarios de
  archivos que se pueden descubrir con `rg` o `glob`.
- **`docs/legacy/` no es documentación vigente.** Es archivo histórico.
- **Los ejemplos usan datos ficticios** y no incluyen tokens, IPs reales ni
  credenciales.

## Índice

### Documentación vigente

- [`phases.md`](phases.md): estado, fase activa y resumen histórico.
- [`architecture/overview.md`](architecture/overview.md): propósito, límites,
  componentes y decisiones de arquitectura.
- [`architecture/cli.md`](architecture/cli.md): comandos, salidas, códigos de
  error y uso por agentes.
- [`architecture/server.md`](architecture/server.md): servidor HTTP, API,
  autenticación, configuración y ciclo de vida.
- [`architecture/apk.md`](architecture/apk.md): metadatos, `versionCode`, ABI,
  firma, SHA-256 y almacenamiento.
- [`architecture/devices.md`](architecture/devices.md): ADB, selección de
  dispositivo, instalación, capturas, `logcat` y doctor de MIUI.
- [`architecture/network.md`](architecture/network.md): IP de LAN, QR, página
  móvil, PWA, HTTP y firewall.
- [`architecture/security.md`](architecture/security.md): modelo de amenaza,
  token, builds de desarrollo y límites.
- [`architecture/integration.md`](architecture/integration.md): integración con
  PocketTool, `apk-local`, watcher y comando `/publicar-apk`.
- [`design/overview.md`](design/overview.md): contrato visual de la web de
  escritorio y la página móvil; reglas en [`design/AGENTS.md`](design/AGENTS.md).
- [`plans/fase-01-mvp-distribucion.md`](plans/fase-01-mvp-distribucion.md):
  plan de la Fase 1.
- [`legacy/README.md`](legacy/README.md): índice del archivo histórico; reglas
  en [`legacy/AGENTS.md`](legacy/AGENTS.md).

### Contexto para agentes

Consulta [`../AGENTS.md`](../AGENTS.md) para el mapa de contexto, las reglas
globales y las skills.

## Mantenimiento

- Ejecuta `npm run docs:audit` (o `node scripts/docs-audit.js`) antes de cerrar
  una fase.
- Presupuestos: `AGENTS.md` raíz 6 KB, `AGENTS.md` de área 4 KB,
  `docs/phases.md` 6 KB, `docs/architecture/*.md` 10 KB, skills 4 KB, comandos
  2 KB, documentos normales 20 KB.
- Al crear o mover un documento, actualiza este índice y los enlaces entrantes.
- Al archivar un plan, muévelo a `docs/legacy/fase-NN-tema.md` y añádelo a
  [`legacy/README.md`](legacy/README.md).
- Si un documento supera su presupuesto, recórtalo, divídelo, muévelo a
  `docs/legacy/` o conviértelo en skill.
- El procedimiento completo vive en la skill `pocketdeploy-docs`.
