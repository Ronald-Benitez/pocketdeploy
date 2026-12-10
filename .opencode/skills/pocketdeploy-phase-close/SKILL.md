---
name: pocketdeploy-phase-close
description: Cierra la fase activa de PocketDeploy. Detecta la fase en docs/phases.md, verifica pruebas y smoke test, actualiza el estado, archiva el plan en docs/legacy y ejecuta la auditoría completa.
---

# PocketDeploy Phase Close

## Detectar la fase activa

1. Lee `docs/phases.md` y busca `^## Fase activa`.
2. Si dice `No hay fase activa`, detente y pide al usuario que indique o cree la
   fase activa. No inventes una fase.
3. Si hay una, usa su número, nombre, fecha de inicio y plan.

## Antes de cerrar

1. Revisa el plan y los criterios de aceptación.
2. Confirma que la implementación está completa y que no quedan pendientes
   críticos.
3. Comprueba que la documentación de la web, CLI y API refleje el código.
4. Si faltan pruebas o smoke test, lista los pendientes y **no** marques la fase
   como finalizada.

## Verificación

Ejecuta y registra:

```bash
npm run docs:audit
node --test
```

Cuando exista el MVP:

```bash
pocketdeploy add <apk>
pocketdeploy serve
pocketdeploy devices
pocketdeploy install --serial <serial> --latest
pocketdeploy doctor --serial <serial>
```

El smoke test real incluye abrir la web, escanear el QR y descargar en un
teléfono. Si no hay teléfono disponible, deja constancia y no bloquees por ello.

## Actualizar documentación

1. `docs/phases.md`: mueve la fase a la tabla, marca `✅ Finalizada`, deja 3–5
   bullets de resultado y enlaces, y deja `No hay fase activa`.
2. `docs/README.md`: actualiza el índice si hay documentos nuevos.
3. `AGENTS.md`: actualiza solo la línea de estado o una regla si cambió.
4. Archiva el plan en `docs/legacy/fase-NN-<tema>.md` con `**Resumen:**`,
   `**Estado:**`, `**Fecha:**`, `**Leer solo si:**`, `## Secciones` y el detalle.
5. `docs/legacy/README.md`: agrega una línea al índice.
6. `docs/architecture/`: actualiza si cambió una decisión o un límite.
7. Elimina duplicados del plan si estaba en otro sitio.

## Cierre

- Pide confirmación antes de marcar la fase como finalizada.
- Reporta: fase cerrada, verificaciones, documentos tocados, commits y
  pendientes.
- No cierres con auditoría, pruebas o smoke test en rojo.

## Referencias

- `docs/phases.md`
- `docs/README.md`
- `docs/legacy/README.md`
- skill `pocketdeploy-docs`
