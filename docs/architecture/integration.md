# Integración con proyectos

**Cuándo leer:** al conectar PocketDeploy con `npm run apk-local` de cualquier
proyecto, automatizar la publicación o documentar el flujo de prueba en el
teléfono.
**Resumen:** cada proyecto produce sus APK en una carpeta; PocketDeploy los
indexa y los publica. La integración es opcional y desacoplada: un flag de
publicación o un watcher sobre la carpeta. PocketTool es el primer caso, no el
único.
**Secciones:** Flujo · Publicación · Watcher · Comando · Versionado · ABI ·
Multi-proyecto · Notas · Fallos · Futuro.

## Flujo

```
Proyecto/dist/apk-local/MiApp-<version>-vc<N>-<abi>.apk
        │
        ├─ pocketdeploy add <ruta> --notes "..."
        └─ pocketdeploy watch dist/apk-local
        │
        ▼
http://<ip-lan>:8787  ── QR ──▶ teléfono personal
        │
        └── adb ──▶ dispositivo de pruebas por USB
```

La app no importa código de PocketDeploy. La integración es por archivos, CLI y,
opcionalmente, HTTP.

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
- Admite varias carpetas y paquetes; no asume que todos los APK son de la misma
  app.

## Comando

Comando de OpenCode previsto: `/publicar-apk`.

1. Ejecuta `npm run apk-local` en el proyecto (o usa el APK indicado).
2. Llama a `pocketdeploy add` con notas.
3. Si hay un dispositivo USB, ofrece instalar y lanzar.
4. Muestra la URL/QR para el teléfono personal.
5. Captura la pantalla si se pidió QA.

El comando no compila si el usuario solo quiere registrar un APK existente.

## Versionado

- Cada proyecto usa su `app.json` y su `--version-code`; el gestor no los cambia.
- El gestor avisa si el `versionCode` no es mayor que el instalado.
- Para que Android acepte la actualización, la firma debe ser la misma y el
  `versionCode` mayor.
- Los builds locales suelen usar la clave debug de Expo; no se publican en Play.
- Las notas pueden salir de `src/release-notes/` o de `--notes`.

## ABI

- El dispositivo de pruebas puede ser `arm64-v8a` o `x86_64`; el gestor lee la
  ABI real y recomienda el build compatible.
- Si solo hay una ABI y no coincide, se detiene con un mensaje claro.
- Un APK universal sirve para ambos, pero pesa más.

## Multi-proyecto

Cada proyecto conectado tiene `.devtools/project.json`:

```json
{
  "schema": 1,
  "id": "mi-app",
  "name": "Mi App",
  "builds": {
    "dirs": ["dist/apk-local"],
    "packages": [
      { "id": "android", "package": "com.ejemplo.miapp", "label": "Mi App" }
    ]
  },
  "design": { "workspace": "design/boardlab" }
}
```

- `pocketdeploy project init` crea el manifiesto y registra el proyecto en
  `$XDG_DATA_HOME/pocketdeploy/projects.json`.
- Los builds y el estado por dispositivo viven en
  `<proyecto>/.devtools/local/pocketdeploy/` (fuera de Git).
- El gateway `serve` agrupa todos los proyectos; las rutas
  `/api/projects/:id/...` aíslan builds, dispositivos y estado.
- `install --latest` y `launch` usan el último paquete de ese dispositivo en el
  proyecto activo; `--package` lo fuerza.
- La web permite cambiar de proyecto y nunca lanza “el último build” a ciegas.
- `--data-dir` sigue disponible como modo legado de una sola carpeta.
- No hay nombre de app, package ni carpeta obligatoria en el código ni en la
  configuración.

## Notas

- Las notas del build son texto libre; se muestran en la web y en la página
  móvil.
- No se inventan notas ni se copian claves internas.
- Si el proyecto tiene notas de release, el comando puede enlazarlas, no
  duplicarlas.

## Fallos

- **No hay APK:** `add` falla con `404`/`APK_NOT_FOUND` y una ruta esperada.
- **`aapt` no está:** se registra con fallback y se advierte.
- **Dispositivo no autorizado:** el doctor explica el diálogo de depuración.
- **MIUI rechaza:** el doctor guía; el auto-aceptado es opcional.
- **El teléfono no abre la URL:** comprobar misma Wi-Fi, IP y firewall.
- **Firma distinta:** aviso; no se instala a ciegas.

## MCP e integración con agentes

`pocketdeploy mcp` (o el alias `pocketdeploy-mcp`) es un servidor MCP por stdio
sin dependencias nuevas que reutiliza los mismos módulos que el CLI y la API:
`register_build`, `list_builds`, `get_build`, `latest_build`, `prune_builds`,
`list_devices`, `install_build`, `launch`, `screenshot`, `logcat`, `doctor`,
`qr`, `list_projects` y `get_project`. Respeta `cwd`, `--project` y
`--data-dir`; `install_build` conserva checks, diagnóstico, verificación y
`autoAccept`.

Configuración típica del cliente MCP:

```json
{
  "command": "node",
  "args": ["/ruta/a/pocketdeploy/dist/pocketdeploy/bin/pocketdeploy.js", "mcp"]
}
```

## Futuro

- Endpoint HTTP para que un agente registre un build sin shell (el CLI/MCP ya lo
  cubren).
- Integración con `expo-updates` self-hosted para cambios solo de JS, si el
  proyecto lo adopta.
- Companion Android opcional para avisar de actualizaciones; nunca en el camino
  crítico.
