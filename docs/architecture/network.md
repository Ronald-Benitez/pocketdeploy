# Red, QR y web

**Cuándo leer:** al cambiar la detección de IP, el QR, la página móvil, el
servidor estático o el comportamiento de descarga en Android.
**Resumen:** el servidor detecta la IP de LAN, publica una web de escritorio y
una página móvil, y entrega APK por HTTP con token. El QR es el puente al
teléfono personal.
**Secciones:** Detección de red · QR · Página móvil · Descarga · PWA · HTTP y
avisos · Firewall · Web de escritorio · Accesibilidad.

## Detección de red

- Se recorren las interfaces con `os.networkInterfaces()`.
- Se prefieren direcciones IPv4 privadas: `192.168.x.x`, `10.x.x.x`,
  `172.16–31.x.x`.
- Se excluyen `lo`, `docker`, `br-`, `veth`, `virbr` y similares.
- Si hay varias candidatas, se muestra una y se permite `--host <ip>`.
- Nunca se hardcodea una IP ni se guarda en la configuración.
- La URL se compone como `http://<ip>:<puerto>`.

## QR

- Cada build tiene un QR que apunta a `/apk/<id>?t=<token>`.
- La página móvil tiene un QR de acceso a `/m?t=<token>`.
- El QR se genera como SVG en el servidor para no depender de un servicio
  externo.
- En la terminal, `qr` imprime la URL y, si el entorno lo permite, un QR ASCII.
- El token se puede omitir en la URL si la sesión ya tiene cookie.

## Página móvil

- Ruta `/m`: lista de builds recientes, versión, ABI, tamaño y notas.
- Botón grande “Descargar” por build.
- Detecta el ABI del navegador cuando es posible y recomienda el build
  compatible; si no, muestra todos.
- Estados: cargando, vacío, error y sin builds compatibles.
- Sin autenticación compleja: token en la URL + cookie.
- Optimizada para una mano y pantalla pequeña; sin menús profundos.

## Descarga

- `Content-Type: application/vnd.android.package-archive`.
- `Content-Disposition: attachment; filename="<nombre>.apk"`.
- `Content-Length` y `Accept-Ranges: bytes` para reanudar si el navegador lo
  soporta.
- No se comprime el APK al vuelo.
- El servidor no modifica el archivo.
- Si el token es inválido, `401`; si el build no existe, `404`.

## PWA

- La página móvil `/m` es instalable como PWA desde Chrome (“Añadir a pantalla
  de inicio” o botón **Instalar app** si el navegador emite
  `beforeinstallprompt`).
- `manifest.webmanifest` declara `start_url: /m`, `display: standalone`,
  `theme_color`, iconos 192/512 y variante `maskable`.
- `sw.js` cachea solo el shell estático (`styles.css`, `mobile.js`, manifest,
  iconos y `offline.html`); nunca cachea `/api/`, `/apk/` ni `/qr/` ni
  respuestas autenticadas. Si una navegación falla sin red, sirve
  `offline.html`.
- `/manifest.webmanifest`, `/sw.js`, `/offline.html` e `/icons/*` son públicos
  sin token; los datos y descargas siguen exigiendo token/cookie.
- La PWA no sustituye al instalador del sistema: el APK se sigue instalando con
  un toque. No requiere APK ni permiso de instalación; es un acceso directo.
- Companion Android y OTA self-hosted no se implementan en este repo; quedan
  como opcionales fuera del camino crítico.

## HTTP y avisos

- En LAN se usa HTTP; no se monta TLS en el MVP.
- Chrome puede advertir que el archivo puede dañar el dispositivo y pedir
  “Descargar de todos modos”. Es un paso extra esperado.
- Algunos navegadores de fabricante añaden sus propios avisos.
- No se promete descarga de un toque en todos los navegadores; se documenta el
  comportamiento real.
- Si se necesita evitar avisos, se puede explorar HTTPS local con certificado de
  confianza, pero no es parte del MVP.

## Firewall

- El puerto por defecto es `8787`.
- Si el teléfono no conecta, comprobar que el firewall de la PC permite el
  puerto en la red privada.
- El servidor debe escuchar en la interfaz correcta; `0.0.0.0` es el valor por
  defecto, pero `--host` puede limitarlo.
- No se abre el puerto en el router ni se expone a Internet.

## Web de escritorio

- Panel con builds, dispositivos y acciones.
- QR grande por build para escanear desde el teléfono.
- Estado del servidor y de la red visible.
- Misma API que la CLI; sin rutas privilegiadas.
- Sin framework: HTML, CSS y módulos JS.
- La web no instala por sí misma; delega en la API/ADB.

## Accesibilidad

- Contraste suficiente en claro y oscuro.
- Foco visible y navegación por teclado en la web de escritorio.
- Botones con etiqueta textual, no solo icono.
- La página móvil funciona con zoom y con lector de pantalla.
- Los estados no dependen solo del color.
