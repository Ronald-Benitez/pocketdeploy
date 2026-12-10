# Integración con PocketTool

**Cuándo leer:** al conectar PocketDeploy con `npm run apk-local`, automatizar la
publicación o documentar el flujo de prueba en el teléfono.
**Resumen:** PocketTool produce APK en `dist/apk-local/`; PocketDeploy los indexa
y los publica. La integración es opcional y desacoplada: un flag de publicación o
un watcher sobre la carpeta.
**Secciones:** Flujo · Publicación · Watcher · Comando · Versionado · ABI ·
Notas · Fallos · Futuro.

## Flujo

```
npm run apk-local -- --abi arm64-v8a
        │
        ▼
PocketTool/dist/apk-local/PocketTool-<version>-vc<N>-<abi>.apk
        │
        ├─ pocketdeploy add <ruta> --notes "..."
        └─ pocketdeploy watch dist/apk-local
        │
        ▼
http://<ip-lan>:8787  ── QR ──▶ teléfono personal
        │
        └── adb ──▶ POCO por USB
```

PocketTool no importa código de PocketDeploy. La integración es por archivos,
CLI y, opcionalmente, HTTP.

## Publicación

Dos caminos, ambos válidos:

1. **Explícito:** `apk-local --publish` ejecuta `pocketdeploy add` al terminar.
   Es el camino recomendado para builds con notas y canal.
2. **Watcher:** `pocketdeploy watch dist/apk-local` indexa cualquier APK nuevo.
   Útil si el gestor ya está corriendo y no se quiere tocar el script de build.

El flag `--publish` debe ser opcional. Si `pocketdeploy` no está instalado, el
build termina igual y solo muestra un aviso.

## Watcher

- Vigila la carpeta con `fs.watch` y un escaneo inicial.
- Ignora archivos temporales y APK a medio copiar (tamaño estable durante dos
  lecturas).
- Deduplica por SHA-256.
- No borra entradas si el archivo desaparece; `prune` lo hace explícitamente.
- Registra el evento con ruta, tamaño y versión.

## Comando

Comando de OpenCode previsto: `/publicar-apk`.

1. Ejecuta `npm run apk-local` en PocketTool (o usa el APK indicado).
2. Llama a `pocketdeploy add` con notas.
3. Si hay un dispositivo USB, ofrece instalar y lanzar.
4. Muestra la URL/QR para el teléfono personal.
5. Captura la pantalla si se pidió QA.

El comando no compila si el usuario solo quiere registrar un APK existente.

## Versionado

- PocketTool usa `app.json` y `--version-code`; el gestor no los cambia.
- El gestor avisa si el `versionCode` no es mayor que el instalado.
- Para que Android acepte la actualización, la firma debe ser la misma y el
  `versionCode` mayor.
- Los builds locales usan la clave debug de Expo; no se publican en Play.
- Las notas pueden salir de `src/release-notes/` o de `--notes`.

## ABI

- El POCO X3 Pro es `arm64-v8a`.
- El emulador suele ser `x86_64`.
- El gestor lee la ABI del dispositivo y recomienda el build compatible.
- Si solo hay una ABI y no coincide, se detiene con un mensaje claro.
- Un APK universal sirve para ambos, pero pesa más.

## Notas

- Las notas del build son texto libre; se muestran en la web y en la página
  móvil.
- No se inventan notas ni se copian claves internas.
- Si hay notas de release en PocketTool, el comando puede enlazarlas, no
  duplicarlas.

## Fallos

- **No hay APK:** `add` falla con `404`/`APK_NOT_FOUND` y una ruta esperada.
- **`aapt` no está:** se registra con fallback y se advierte.
- **Dispositivo no autorizado:** el doctor explica el diálogo de depuración.
- **MIUI rechaza:** el doctor guía; el auto-aceptado es opcional.
- **El teléfono no abre la URL:** comprobar misma Wi-Fi, IP y firewall.
- **Firma distinta:** aviso; no se instala a ciegas.

## Futuro

- Servidor MCP con herramientas `register_build`, `list_builds`, `install_build`,
  `launch`, `screenshot`, `logcat` y `doctor`.
- Endpoint para que el agente registre un build sin shell.
- Integración con `expo-updates` self-hosted para cambios solo de JS, si el
  proyecto lo adopta.
- Companion Android opcional para avisar de actualizaciones; nunca en el camino
  crítico.
