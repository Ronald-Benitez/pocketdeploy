# CLI

**Cuándo leer:** al añadir un comando, cambiar salidas, definir códigos de error
o automatizar PocketDeploy desde un agente.
**Resumen:** la CLI es la interfaz principal. Todos los comandos funcionan sin el
servidor, salvo `serve`; `--json` produce salida estable para agentes.
**Secciones:** Contrato · Comandos · Opciones · Salidas · Errores · Agentes.

## Contrato

- Ejecutable: `pocketdeploy` (binario de `bin/pocketdeploy.js`).
- Sin el servidor levantado, `add`, `list`, `devices`, `install`, `launch`,
  `shot`, `logs` y `doctor` deben funcionar.
- `serve` y `mcp` son comandos de larga duración.
- Los comandos son idempotentes cuando tiene sentido: registrar el mismo APK dos
  veces no duplica la entrada.
- Ningún comando borra builds sin `--force` o confirmación interactiva.
- La salida humana es breve; la salida `--json` es la fuente para scripts.

## Proyecto activo

- `--project <id|ruta>` manda.
- Si no, se busca `.devtools/project.json` subiendo desde el cwd.
- Si no, se usa el único proyecto registrado; con varios, error
  `PROJECT_REQUIRED`.
- El estado del proyecto vive en `.devtools/local/pocketdeploy/`; el índice en
  `$XDG_DATA_HOME/pocketdeploy/projects.json` y la config/token en
  `$XDG_CONFIG_HOME/pocketdeploy/config.json`.
- `--data-dir` mantiene el modo legado de una carpeta.

## Comandos

| Comando | Uso | Efecto |
| --- | --- | --- |
| `project` | Gestionar proyectos | `init`, `add`, `list`, `show`, `remove` |
| `add <apk>` | Registrar un build | Calcula metadatos y lo añade al proyecto activo |
| `list` | Listar builds | Tabla ordenada por fecha |
| `serve` | Levantar servidor y web | API + QR + descargas |
| `watch <dir>` | Vigilar una carpeta | Registra APK nuevos automáticamente |
| `devices` | Listar dispositivos | Serial, modelo, Android, ABI, app del paquete elegido |
| `install <id>` | Instalar un build | `adb install -r`, con comprobaciones, diagnóstico y verificación |
| `launch` | Abrir la app | Lanza el último paquete de ese dispositivo o `--package` |
| `shot` | Captura de pantalla | PNG del dispositivo |
| `logs` | Leer `logcat` | Últimas N líneas, filtrables |
| `doctor` | Diagnosticar MIUI/ADB | Comprobaciones y pasos accionables |
| `qr <id>` | Mostrar URL/QR | URL de descarga y QR en terminal o archivo |
| `prune` | Limpiar entradas | Elimina referencias a APK inexistentes |
| `token` | Mostrar/rotar token | Acceso al panel y a las descargas |
| `mcp` | Servidor MCP por stdio | Envoltorio JSON-RPC para agentes |

## Opciones

| Opción | Aplica a | Uso |
| --- | --- | --- |
| `--project <id\|ruta>` | Todos | Fuerza el proyecto activo |
| `--data-dir <dir>` | Todos | Modo legado de una sola carpeta |
| `--serial <serial>` | Comandos de dispositivo | Selecciona el teléfono |
| `--latest` | `install` | Build más reciente del paquete del dispositivo, o global |
| `--abi <abi>` | `add`, `install` | Filtra o fuerza ABI |
| `--notes <texto>` | `add` | Notas del build |
| `--channel <nombre>` | `add`, `list` | Canal lógico (`dev`, `preview`) |
| `--package <paquete>` | `devices`, `add`, `install`, `launch` | Fuerza o filtra el paquete |
| `--copy` | `add` | Copia el APK al estado local del proyecto |
| `--auto-accept` | `install` | Pulsa el diálogo visible de MIUI y reporta taps/fallos |
| `--dry-run` | `install` | Comprueba sin instalar |
| `--port <n>` | `serve` | Puerto, por defecto 8787 |
| `--host <ip>` | `serve` | Interfaz, por defecto LAN |
| `--json` | Todos | Salida JSON estable |
| `--force` | `prune`, `install` | Salta confirmaciones seguras |

## Salidas

Humana:

```
$ pocketdeploy list
ID        VERSIÓN   VC   ABI          TAMAÑO   FECHA
a1b2c3d4  4.1.0     84   arm64-v8a    51.7 MB  2026-12-09 18:39
```

`--json` devuelve un objeto con `ok`, `data` y `warnings`:

```json
{
  "ok": true,
  "data": [{ "id": "a1b2c3d4", "versionName": "4.1.0", "versionCode": 84 }],
  "warnings": []
}
```

## Errores

- Código `0`: éxito.
- Código `1`: error de uso o validación.
- Código `2`: error de entorno (sin `adb`, sin dispositivo, sin `aapt`).
- Código `3`: error de instalación del dispositivo.
- Código `4`: error de red o servidor.

Cada error imprime `code`, mensaje y detalle real. En `--json`, el error va en
`error: { code, message, detail }`. No se muestra “la acción no se pudo
completar” sin causa.

## Agentes

- `pocketdeploy mcp` o `pocketdeploy-mcp` expone las mismas operaciones por MCP
  stdio (JSON-RPC 2.0 por líneas, sin logs en stdout).
- Preferir `--json` y `--serial` explícito.
- No ejecutar `install` sobre varios dispositivos sin confirmación.
- `doctor` antes de reintentar una instalación fallida.
- `add` acepta rutas absolutas y relativas; el agente debe pasar la ruta del APK
  recién compilado.
- Los comandos no abren un editor interactivo ni piden input si reciben
  `--json`.
