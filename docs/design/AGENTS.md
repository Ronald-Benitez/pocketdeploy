# AGENTS.md — Diseño

Reglas locales del diseño de la web de PocketDeploy. La interfaz es código:
HTML, CSS y JS puro. No hay Penpot ni un espejo separado.

## Cuándo leer

- Antes de crear o cambiar una pantalla, un componente o un estado visible.
- Al revisar accesibilidad, responsive o consistencia visual.

## Orden de lectura

1. [`overview.md`](overview.md): contrato, pantallas, tokens y estados.

## Reglas

- **La web es la fuente de verdad.** No hay documento de diseño que autorice
  cambios de producto por sí solo.
- **Dos vistas:** panel de escritorio y página móvil. Comparten tokens, no
  layout.
- **Superficies sólidas:** sin glass, sin sombras duras, sin degradados
  decorativos.
- **Tokens:** color, espacio, radio y tipografía viven en variables CSS. No
  hardcodees valores en componentes.
- **Claro y oscuro:** ambos modos usan el mismo contrato; el oscuro no reutiliza
  colores del claro.
- **Estados:** vacío, carga, error y éxito se diseñan, no se improvisan.
- **Accesibilidad:** foco visible, contraste, etiquetas y navegación por teclado.
- **Móvil:** botones grandes, una mano, sin menús profundos.
- **Sin iconos solos:** todo icono accionable tiene etiqueta o `aria-label`.
- **Cierre:** actualizar `overview.md` y las capturas si cambia una pantalla.

## Verificación

- `npm run docs:audit`.
- Recorrido manual en escritorio y móvil.
- Revisión de contraste y foco.
- Capturas fuera del repositorio.

## Referencias

- [`overview.md`](overview.md)
- Skill `pocketdeploy-web`
