---
name: pocketdeploy-web
description: Mantiene la web de escritorio y la página móvil de PocketDeploy en HTML, CSS y JS puro. Úsala para layout, tokens, QR, estados, responsive y accesibilidad.
---

# PocketDeploy Web

## Principios

- HTML, CSS y módulos JS. Sin framework y sin bundler.
- La web consume la misma API que la CLI.
- Dos vistas: panel de escritorio y página móvil.
- Superficies sólidas, tokens CSS y estados explícitos.
- Sin dependencias de CDN.

## Estructura

- `web/index.html`: panel de escritorio.
- `web/mobile.html`: página móvil.
- `web/app.js`: lógica compartida.
- `web/styles.css`: tokens y componentes.
- El servidor sirve estos archivos; no hay build.

## Tokens

- Prefijo `--pd-`.
- Semánticos: `background`, `surface`, `surfaceMuted`, `text`, `textMuted`,
  `border`, `primary`, `onPrimary`, `danger`, `success`, `warning`.
- Espaciado en múltiplos de 4; radios 8–16.
- Claro y oscuro con el mismo contrato.

## Pantallas

- Panel: builds, dispositivos, QR y estado del servidor.
- Detalle: metadatos, notas, QR y descarga.
- Móvil: lista de builds y botón de descarga grande.
- Doctor: comprobaciones con `OK/WARN/FAIL`.

## Estados

- Vacío: cómo registrar el primer build.
- Carga: esqueleto o texto breve.
- Error: código, causa y acción.
- Sin dispositivo: comando para conectar.
- Build incompatible: ABI/versión y alternativa.

## Accesibilidad

- Contraste AA, foco visible, `aria-label` en iconos.
- Navegación por teclado en escritorio.
- QR con texto alternativo y URL copiable.
- Estados con texto, no solo color.

## Pruebas

- Abrir en escritorio y en un teléfono real.
- Comprobar descarga, QR y estados.
- Revisar claro/oscuro y zoom.
- Capturas fuera del repositorio.

## Referencias

- `docs/design/overview.md`
- `docs/design/AGENTS.md`
- `docs/architecture/network.md`
