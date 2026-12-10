---
name: pocketdeploy-adb
description: Opera dispositivos Android por ADB y diagnostica restricciones de MIUI en PocketDeploy. Úsala para install/launch/shot/logs, selección de dispositivo, doctor y auto-aceptado del diálogo.
---

# PocketDeploy ADB

## Descubrimiento

```bash
adb devices -l
adb -s <serial> shell getprop ro.product.model
adb -s <serial> shell getprop ro.product.cpu.abi
adb -s <serial> shell getprop ro.miui.ui.version.name
adb -s <serial> shell dumpsys package <package> | grep -E 'versionCode|versionName'
```

- Solo dispositivos en estado `device`.
- `unauthorized`, `offline` y `no permissions` se reportan con causa.
- Con varios dispositivos, `--serial` es obligatorio.

## Instalación

1. Comprueba paquete, `versionCode` y ABI.
2. `adb -s <serial> install -r <apk>`.
3. Si falla, ejecuta el doctor antes de reintentar.
4. Si funciona, lanza con `monkey` o `am start`.
5. Captura con `adb -s <serial> exec-out screencap -p`.

## MIUI

Síntoma: `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`.

1. Ajustes → buscar “Install via USB” → Seguridad → limpiar rechazos.
2. Activar “Instalar vía USB”.
3. Activar “Depuración USB (ajustes de seguridad)”.
4. Desbloquear y mantener la pantalla encendida.
5. Reintentar.

No cambies ajustes del teléfono por tu cuenta. El doctor solo lee y guía.

## Auto-aceptado

- Opt-in: `install --auto-accept`.
- Lanza `adb install` en segundo plano.
- `uiautomator dump` + parseo de `bounds`.
- Pulsa `Instalar`, `Install`, `Continuar` u `OK`.
- Repite con timeout; si no puede, pide el toque manual.
- Requiere pantalla desbloqueada y depuración segura.
- No automatiza permisos, accesibilidad ni “apps desconocidas”.

## Capturas y logs

- Capturas a `/tmp/opencode` o fuera del repo.
- `adb exec-out screencap -p` para binario limpio.
- `adb logcat -d -t <n>` para últimas líneas.
- No dejes archivos temporales en el teléfono.

## Prohibido

- Root, Magisk o parches.
- Device Owner/Shizuku en el camino crítico.
- Instalar en todos los dispositivos.
- Ocultar el stderr de ADB.

## Referencias

- `docs/architecture/devices.md`
- `docs/architecture/security.md`
