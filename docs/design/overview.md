# Diseño de la web

**Cuándo leer:** al crear o cambiar el panel de escritorio, la página móvil, el
QR o los estados de la interfaz.
**Resumen:** dos vistas con el mismo lenguaje visual: un panel de escritorio para
gestionar builds y dispositivos, y una página móvil para descargar. Superficies
sólidas, tokens CSS y estados explícitos.
**Secciones:** Contrato · Pantallas · Layout · Tokens · Estados · Responsive ·
Accesibilidad · Contenido.

## Contrato

- La interfaz es código; no hay Penpot ni mockup separado.
- El panel de escritorio puede ser más denso; la página móvil debe ser simple.
- La acción principal de la página móvil es descargar; la del panel es instalar o
  compartir un QR.
- No se muestran datos que el servidor no tenga. Si falta un dato, se muestra
  “—”, no se inventa.
- Los errores muestran código y causa, no un texto genérico.

## Pantallas

| Pantalla | Ruta | Objetivo |
| --- | --- | --- |
| Panel | `/` | Builds, dispositivos y acciones |
| Detalle de build | `/build/:id` | Metadatos, notas, QR y descarga |
| Dispositivos | `/devices` | Estado y acciones por serial |
| Diagnóstico | `/doctor` | Comprobaciones de ADB/MIUI |
| Página móvil | `/m` | Descargar builds e instalar la PWA |
| QR | `/qr/:id.svg` | Imagen para escanear |

## Layout

**Escritorio:**

- Cabecera con nombre, URL de LAN, estado del servidor y token (oculto).
- Columna principal: tabla de builds.
- Columna lateral: dispositivos conectados y accesos rápidos.
- El QR se abre en un modal o panel lateral, nunca en una página nueva sin
  contexto.

**Móvil:**

- Cabecera compacta con nombre y estado.
- Lista de builds con versión, ABI, tamaño y fecha.
- Botón “Descargar” grande por build.
- Notas plegables.
- Sin tablas horizontales.

## Tokens

- Variables CSS con prefijo `--pd-`.
- Semánticos: `background`, `surface`, `surfaceMuted`, `text`, `textMuted`,
  `border`, `primary`, `onPrimary`, `danger`, `success`, `warning`.
- Radios: tarjetas 12–16, campos 8–10, botones 10.
- Tipografía del sistema; no se cargan fuentes externas.
- Espaciado en múltiplos de 4.
- Iconos: SVG inline o caracteres; no se depende de una CDN.

## Estados

- **Vacío:** explica cómo registrar el primer build.
- **Carga:** esqueleto o texto breve; sin spinners infinitos.
- **Error:** código, causa y acción sugerida.
- **Sin dispositivo:** muestra el comando para conectar por USB.
- **Sin red:** `offline.html` explica que la PC no responde y permite reintentar.
- **PWA instalable:** botón **Instalar app** solo cuando el navegador lo ofrece.
- **Build incompatible:** explica ABI/versión y ofrece el build correcto.
- **Descarga:** progreso si el navegador lo permite; si no, enlace directo.

## Responsive

- Punto de corte principal: 720 px.
- Por debajo, una columna y acciones apiladas.
- La página móvil no muestra la tabla de escritorio.
- El QR se puede ampliar; el texto de la URL se puede copiar.
- Nada depende de hover.

## Accesibilidad

- Contraste AA en claro y oscuro.
- Foco visible en enlaces, botones y campos.
- `aria-label` en iconos y acciones.
- El QR tiene texto alternativo con la URL.
- Los estados usan texto además de color.
- La navegación por teclado cubre el panel de escritorio.

## Contenido

- Textos en español neutro; los identificadores técnicos se mantienen.
- Fechas en formato local legible.
- Tamaños en MB con un decimal.
- No se muestran rutas absolutas de la PC en la página móvil.
- Las notas del build son texto plano, sin HTML.
