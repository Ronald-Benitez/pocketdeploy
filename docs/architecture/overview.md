# Arquitectura general

**Cuándo leer:** al añadir una capacidad, cambiar el modelo de datos, revisar
límites o explicar cómo se relacionan CLI, servidor, web y ADB.
**Resumen:** PocketDeploy es un servidor local en Node que indexa APK, los sirve
por LAN y opera dispositivos Android por ADB. La CLI es la interfaz principal;
la web es la cara humana y el QR es el puente al teléfono personal.
**Secciones:** Propósito · Límites · Componentes · Flujo · Estructura ·
Decisiones · Restricciones.

## Propósito

Separar la distribución de APK del proyecto que los produce. Un build termina en
una carpeta; PocketDeploy lo registra, lo publica en la LAN y lo instala en el
dispositivo correcto sin depender de WhatsApp, memorias USB ni un emulador.
Convive con varios proyectos y paquetes a la vez; no asume una app concreta.

## Límites

**Dentro del alcance:**

- indexar APK locales y enriquecer sus metadatos;
- indexar y operar varios paquetes y proyectos en el mismo registro;
- servirlos por LAN con QR y página móvil;
- instalar, lanzar, capturar y leer logs del dispositivo por ADB;
- diagnosticar las restricciones de MIUI y ayudar a resolverlas;
- dar una interfaz estable a agentes (CLI, API HTTP y MCP por stdio).

**Fuera del alcance:**

- sustituir Google Play o un MDM;
- instalar en dispositivos remotos fuera de la LAN;
- root, saltos de verificación, Device Owner o instalación silenciosa
  garantizada;
- gestionar cuentas, usuarios o permisos multiusuario;
- compilar APK; eso lo hace el proyecto que los produce.

## Componentes

| Componente | Responsabilidad |
| --- | --- |
| Registro | Altas, deduplicación, búsqueda, `latest` y poda de builds |
| Analizador de APK | Paquete, versiones, ABI, firma, SHA-256 y notas |
| Servidor HTTP | API, estáticos, descargas, QR y página móvil |
| Web | Panel de escritorio y página de descarga para el teléfono |
| Adaptador ADB | Dispositivos, instalación, lanzamiento, captura y logs |
| Doctor MIUI | Detección de restricciones y guía accionable |
| CLI | Interfaz principal para humanos y agentes |
| MCP | Servidor stdio con herramientas de builds, dispositivos y diagnóstico |

## Flujo

1. El proyecto declara `.devtools/project.json` y compila un APK en
   `dist/apk-local/`.
2. `pocketdeploy add` o el watcher lo indexa en el estado del proyecto
   (`.devtools/local/pocketdeploy/`).
3. El gateway (`serve`) agrupa todos los proyectos registrados y publica cada
   build en `http://<ip-lan>:8787/api/projects/:id/...`.
4. **Frente USB:** la CLI detecta el dispositivo, comprueba compatibilidad e
   instala con `adb`; luego puede lanzar, capturar o leer logs.
5. **Frente QR:** el teléfono personal escanea el QR, descarga el APK por Wi-Fi
   y confirma la instalación con un toque.

## Estructura actual

```
pocketdeploy/
├─ bin/pocketdeploy.js
├─ src/
│  ├─ cli.js
│  ├─ server.js
│  ├─ project.js      # manifiesto .devtools/project.json
│  ├─ projects.js     # índice XDG de proyectos
│  ├─ state.js        # builds/estado local por proyecto
│  ├─ registry.js
│  ├─ apk.js
│  ├─ adb.js          # incluye doctor y auto-aceptado de MIUI
│  ├─ install.js
│  ├─ auth.js
│  ├─ config.js
│  ├─ mcp.js
│  ├─ net.js
│  └─ util.js
├─ web/
├─ scripts/build-dist.js
└─ test/
```

Los datos de proyectos reales no viven aquí: cada proyecto guarda su manifiesto
y su estado local. `npm run dist` genera `dist/pocketdeploy/` (ignorado por
Git) con `AGENTS.md` para agentes.

La estructura ya está implementada para la Fase 1. Los cambios estructurales se
reflejan aquí.

## Decisiones

- **Servidor en la PC, no app Android.** Una app no puede usar ADB sin Shizuku o
  root, y su propia instalación vuelve a chocar con MIUI.
- **CLI primero.** El agente ya tiene shell; la API y MCP se construyen sobre los
  mismos comandos para no duplicar lógica.
- **Sin base de datos.** Un JSON atómico es suficiente para decenas o cientos de
  builds y evita un servicio más.
- **Sin Docker.** El objetivo es reducir RAM y arranque, no añadir contenedores.
- **Token en la LAN.** El servidor no debe quedar abierto a cualquier vecino de
  la red.
- **Un dispositivo a la vez por defecto.** Evita instalar en el teléfono
  equivocado.

## Restricciones

- Node 22 y `adb` en PATH; `aapt`/`apksigner` son opcionales pero recomendados.
- El teléfono y la PC deben estar en la misma red para el QR.
- HTTP en LAN puede provocar un aviso extra del navegador al descargar APK.
- Los builds de desarrollo usan firma debug; la actualización exige la misma
  firma y un `versionCode` mayor.
- MIUI puede mostrar un diálogo por instalación; el sistema no promete
  instalación silenciosa.

## Criterios de arquitectura

- Un comando nuevo debe poder usarse sin el servidor.
- El servidor no debe contener reglas de negocio que la CLI no pueda ejecutar.
- Toda escritura en `data/` es atómica y tolerante a un corte.
- La web consume la misma API que la CLI; no tiene una ruta privilegiada.
- Los errores muestran causa y código, nunca “no se pudo completar”.
