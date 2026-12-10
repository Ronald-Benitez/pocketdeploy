# Archivo histórico

Aquí se conserva el detalle de trabajo ya completado para no cargar el contexto
diario de [`../phases.md`](../phases.md).

**Cómo leer:** empieza por el `**Resumen:**` de cada documento. Si necesitas
detalle, usa `**Secciones:**` y busca el encabezado con
`rg -n "^## " archivo.md`; no leas el plan completo.

**Nombres:** `fase-NN-tema.md` con el número de la fase (dos dígitos). Si un
documento cubre varias fases, usa `fase-NN-MM-tema.md`. Si una fase tiene varias
partes (plan y continuación, por ejemplo), va en un solo archivo con una sección
por parte.

**Navegación:** cada documento enlaza a su fase anterior y siguiente, a este
índice y a [`../phases.md`](../phases.md). Con Obsidian, abre la carpeta
`pocketdeploy` como bóveda y usa el grafo o los enlaces de cada documento.

## Índice por fase

| Fase | Documento | Contenido |
| --- | --- | --- |
| 1 | [`fase-01-mvp-distribucion.md`](fase-01-mvp-distribucion.md) | MVP: CLI, registro, servidor, QR, ADB, pruebas y smoke test. |

Los planes activos viven en [`../plans/`](../plans/). Este directorio solo
contiene fases cerradas.
