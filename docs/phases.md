# Plan de fases

**Cuándo leer:** al consultar el estado vigente, la fase activa o el resumen
histórico de PocketDeploy.
**Resumen:** estado de las fases, fase activa y enlaces al plan y a la
arquitectura. Las reglas no viven aquí.
**Secciones:** Estado · Fase activa · Resultado Fase 0 · Resumen histórico ·
Decisiones.

**Última actualización:** 2026-12-09

## Estado

| Fase | Estado | Fecha |
| --- | --- | --- |
| Fase 0 — Base documental y contrato | ✅ Finalizada | 2026-12-09 |
| Fase 1 — MVP de distribución | ⏳ Planificada | — |
| Fase 2 — MIUI y operación robusta | ⏳ Planificada | — |
| Fase 3 — Integración con PocketTool y agentes | ⏳ Planificada | — |
| Fase 4 — PWA, companion y OTA opcional | ⏳ Planificada | — |

## Fase activa

No hay fase activa. La siguiente es la Fase 1 — MVP de distribución; su plan
vive en [`plans/fase-01-mvp-distribucion.md`](plans/fase-01-mvp-distribucion.md).

## Resultado Fase 0

- Repositorio y estructura documental creados antes que el código de producto.
- Contrato documental, índice, fases, arquitectura, diseño y plan de la Fase 1.
- Skills y comandos para mantenimiento, verificación y cierre de fase.
- Auditoría de documentación (`scripts/docs-audit.js`) con presupuestos,
  cabeceras, índices, enlaces y anclas.
- Decisiones cerradas: servidor en la PC, CLI primero, teléfono por navegador/PWA,
  QR para el teléfono personal y un toque manual para instalar.

## Resumen histórico

La documentación nace de las decisiones tomadas al revisar el flujo de PocketTool:
Penpot y el emulador consumían RAM, el APK se movía por WhatsApp y MIUI bloqueaba
la instalación desatendida. PocketDeploy separa el problema de distribución del
problema de diseño y lo resuelve con un servidor local, ADB y QR.

## Decisiones

- Arquitectura y límites: [`architecture/overview.md`](architecture/overview.md).
- Contrato de la web: [`design/overview.md`](design/overview.md).
- Plan de la siguiente fase: [`plans/fase-01-mvp-distribucion.md`](plans/fase-01-mvp-distribucion.md).
- Reglas globales: [`../AGENTS.md`](../AGENTS.md).
