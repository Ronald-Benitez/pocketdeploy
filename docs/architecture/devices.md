# Dispositivos, ADB y MIUI

**Cuándo leer:** al instalar, depurar un fallo de ADB, añadir una acción de
dispositivo o explicar el comportamiento de MIUI.
**Resumen:** PocketDeploy usa ADB para el frente USB y el navegador para el
teléfono personal. En MIUI la instalación desatendida no está garantizada; el
doctor y el auto-aceptado del diálogo son ayudas, no promesas.
**Secciones:** Descubrimiento · Selección · Operaciones · MIUI · Doctor ·
Auto-aceptado · Diagnóstico · Límites · Matriz de prueba.

## Descubrimiento

- `adb devices -l` lista dispositivos y estado.
- Solo se consideran dispositivos en estado `device`; `offline`, `unauthorized`
  y `no permissions` se reportan con su causa.
- Se leen propiedades: `ro.product.model`, `ro.product.manufacturer`,
  `ro.build.version.release`, `ro.build.version.sdk`, `ro.product.cpu.abi`,
  `ro.miui.ui.version.name`.
- La app instalada se consulta con `dumpsys package <package>`.
- El emulador es un dispositivo más; no es el objetivo principal y no se levanta
  automáticamente.

## Selección

- Si hay un solo dispositivo, se usa por defecto.
- Si hay varios, `install`, `launch`, `shot`, `logs` y `doctor` exigen
  `--serial`.
- Nunca se instala en todos los dispositivos a la vez.
- La web muestra el serial, modelo, Android y ABI para evitar confusiones.

## Operaciones

| Acción | Comando ADB | Nota |
| --- | --- | --- |
| Instalar | `adb -s <serial> install -r <apk>` | Comprueba paquete/versión/ABI antes |
| Lanzar | `adb -s <serial> shell monkey -p <package> -c android.intent.category.LAUNCHER 1` | O `am start` si hay activity conocida |
| Capturar | `adb -s <serial> exec-out screencap -p` | PNG binario, sin `\r` |
| Logs | `adb -s <serial> logcat -d -t <n>` | Filtrable por tag/paquete |
| Propiedades | `adb -s <serial> shell getprop <clave>` | Lectura |
| Desinstalar | `adb -s <serial> uninstall <package>` | Solo con confirmación explícita |

- Las capturas se guardan fuera del repositorio (`/tmp/opencode` o similar).
- Los comandos no dejan archivos temporales en el teléfono salvo que sea
  imprescindible.
- Los errores de ADB se muestran con el stderr real, no resumidos.

## MIUI

Síntoma típico: `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`.

Causas conocidas:

1. “Instalar vía USB” está desactivado.
2. MIUI muestra un diálogo por cada `adb install`; “recordar mi elección” no
   siempre se respeta.
3. La lista de instalaciones rechazadas conserva una denegación previa.
4. “Depuración USB (ajustes de seguridad)” está desactivada, así que
   `adb shell input` no puede pulsar el diálogo.
5. El teléfono está bloqueado o la pantalla se apagó durante la instalación.

Pasos que muestra el doctor:

1. Ajustes → buscar “Install via USB” → opción de Seguridad → limpiar las
   instalaciones rechazadas.
2. Activar “Instalar vía USB”.
3. Activar “Depuración USB (ajustes de seguridad)”.
4. Desbloquear el teléfono y mantener la pantalla encendida.
5. Reintentar `pocketdeploy install`.

## Doctor

`pocketdeploy doctor` comprueba:

- `adb` en PATH y versión;
- dispositivos conectados y autorizados;
- modelo, Android, MIUI y ABI;
- `settings get secure install_non_market_apps`;
- `settings get global development_settings_enabled`;
- `settings get global adb_enabled` (Depuración USB);
- en MIUI, `settings get secure adb_install_need_confirm` (si pedirá diálogo);
- estado de pantalla con `dumpsys power`/`dumpsys window`
  (encendida/bloqueada);
- espacio libre suficiente para el APK;
- versión instalada y compatibilidad con el build elegido.

La salida humana usa `OK`, `WARN`, `FAIL` y una recomendación por fallo. `--json`
devuelve el mismo estado en un array de comprobaciones. El doctor nunca cambia
ajustes del teléfono por su cuenta.

## Auto-aceptado

`install --auto-accept` es opcional y best-effort:

1. Lanza `adb install` en segundo plano.
2. Consulta la UI con `uiautomator dump`.
3. Busca botones visibles con texto `Instalar`, `Install`, `Continuar` o `OK`.
4. Pulsa el centro con `adb shell input tap`.
5. Repite hasta que la instalación termine o venza el tiempo.

Requisitos: pantalla desbloqueada, “Depuración USB (ajustes de seguridad)”
activa y diálogo visible. Si MIUI no permite inyectar eventos, se detiene y pide
el toque manual. No se automatizan permisos, accesibilidad, “instalar apps
desconocidas” ni ajustes de seguridad.

## Diagnóstico

`diagnoseInstallResult` clasifica el fallo después de `adb install` y devuelve
`code`, `title`, `detail`, `recommendation` y `steps`:

| Código | Causa | Acción |
| --- | --- | --- |
| `MIUI_USER_RESTRICTED` | MIUI canceló la instalación USB | Activar Instalar vía USB y Depuración USB (ajustes de seguridad), limpiar rechazos, desbloquear pantalla |
| `SIGNATURE_MISMATCH` | Otra firma instalada | Usar la misma clave o desinstalar antes; `--force` no salta la firma |
| `VERSION_DOWNGRADE` | `versionCode` menor | Subir `versionCode` y recompilar |
| `INSUFFICIENT_STORAGE` | Poco espacio | Liberar espacio en el teléfono |
| `ALREADY_EXISTS` | Paquete existente sin reemplazo | Revisar firma/versión o desinstalar con confirmación |
| `INSTALL_TIMEOUT` | `adb install` no terminó | Pantalla desbloqueada, usar `--auto-accept` o confirmar manualmente |
| `INSTALL_FAILED` | Otro error | Revisar salida de `adb` y ejecutar `doctor` |

Tras un `Success`, `install` consulta `dumpsys package` y devuelve
`verification: { verified, installed, reason, versionCode, expectedVersionCode,
versionName }`. Si el paquete o la versión no coinciden, CLI y web muestran un
aviso explícito. El resultado de auto-aceptado incluye `taps`, `tapFailures`,
`uiDumps`, `uiErrors`, `lastTapped`, `lastTapError` y `timedOut`.

## Límites

- No hay root ni Magisk.
- Device Owner y Shizuku quedan fuera del camino crítico; pueden documentarse
  como experimentos, nunca como requisito.
- La instalación silenciosa no se garantiza en MIUI.
- El teléfono personal no se conecta por USB; su camino es QR + navegador.

## Matriz de prueba

| Dispositivo | Camino | Qué valida |
| --- | --- | --- |
| Dispositivo de pruebas (MIUI 13, Android 12) | USB | Doctor, install, launch, screenshot, logs |
| Emulador Android | USB | Fallback de desarrollo, no requisito |
| Teléfono personal | QR/LAN | Descarga, MIME, un toque de instalación |
| Sin dispositivo | — | Errores claros y salida `--json` |
