---
description: Planifica, implementa y verifica una funcionalidad de PocketDeploy
---

Funcionalidad: $ARGUMENTS

Trabaja en este orden.

## 1. Plan

- Carga `pocketdeploy-docs` y `pocketdeploy-core`.
- Crea o actualiza `docs/plans/fase-NN-...` con decisión, alcance, CLI/API,
  web, pruebas y criterios.
- Actualiza `docs/phases.md` solo al iniciar o cerrar la fase.
- No escribas código sin plan aprobado.

## 2. Implementación

- Respeta los invariantes de `pocketdeploy-core`.
- Comparte lógica entre CLI, API y web; no dupliques.
- Para ADB/MIUI, carga `pocketdeploy-adb`.
- Para la web, carga `pocketdeploy-web`.
- Añade pruebas y actualiza la documentación en el mismo cambio.

## 3. Verificación

- Ejecuta `npm run docs:audit` y `node --test`.
- Si hay dispositivo, prueba `doctor`, `install`, `launch`, `shot` y `logs`.
- Si hay teléfono personal, prueba el QR y la descarga.
- Registra el resultado real, no un resumen optimista.

## Reglas

- Sin Docker, nube, root ni saltos de permisos.
- No avances sin aprobación del plan.
- Un cambio visible actualiza README y docs.
