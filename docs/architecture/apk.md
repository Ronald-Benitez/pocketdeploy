# APK y metadatos

**Cuándo leer:** al registrar builds, calcular versiones, comparar firmas,
resolver incompatibilidades de ABI o definir qué se guarda.
**Resumen:** el APK es la fuente de verdad de sus metadatos. PocketDeploy lee
paquete, versiones, ABI y firma, calcula SHA-256 y avisa antes de una
actualización incompatible.
**Secciones:** Identidad · Extracción · Versionado · Firma · Almacenamiento ·
Casos límite · Pruebas.

## Identidad

Un build se identifica por:

1. `sha256` del archivo (identidad de contenido);
2. `package` + `versionCode` + `abi` (identidad lógica).

El nombre del archivo es una pista, no la fuente de verdad. Dos APK con el mismo
nombre y contenido distinto son builds distintos; dos copias del mismo APK son el
mismo build.

## Extracción

Orden de preferencia:

1. `aapt dump badging <apk>` para `package`, `versionCode`, `versionName` y
   `native-code`.
2. `apksigner verify --print-certs <apk>` para la huella del certificado.
3. Nombre del archivo como fallback: `PocketTool-<version>-vc<N>-<abi>.apk`.
4. `stat` para tamaño y fecha.

Si `aapt` no está disponible, el registro funciona con el fallback y marca
`metadataSource: "filename"` para que la web lo advierta. No se inventan valores.

## Versionado

- `versionCode` debe ser un entero creciente. Android rechaza una actualización
  con el mismo valor o menor.
- `versionName` es informativo; no se usa para comparar.
- Antes de instalar, PocketDeploy lee la versión instalada con
  `adb shell dumpsys package <package>` y avisa si el APK no es más nuevo.
- `--force` permite intentarlo, pero no salta la política del sistema.
- El gestor no modifica el APK ni su manifiesto; solo lo describe.

## Firma

- Los builds locales de Expo suelen usar la clave debug. La misma clave debe
  conservarse para actualizar sin desinstalar.
- Se guarda la huella del certificado en el registro.
- Si un build nuevo cambia la huella, la web y la CLI muestran una advertencia
  explícita: probablemente haya que desinstalar y perder datos.
- No se guardan claves privadas ni contraseñas en `data/`.

## Almacenamiento

- Por defecto, el registro apunta al APK original en `dist/apk-local/`.
- `add --copy` copia el APK a `data/apks/<sha256>.apk` si se quiere
  independencia de la carpeta de build.
- `prune` elimina entradas cuyo archivo ya no existe; `prune --files` puede
  borrar copias internas, siempre con confirmación.
- La descarga usa `Content-Type: application/vnd.android.package-archive` y
  `Content-Disposition: attachment`.
- Los APK no se versionan en git.

## Casos límite

- **APK universal:** ABI `universal`; sirve para cualquier dispositivo, pero pesa
  más.
- **Split APK / App Bundle:** el MVP asume un APK instalable. Los splits se
  documentan como fuera de alcance hasta que exista una necesidad real.
- **APK corrupto:** `aapt` falla; `add` rechaza el archivo con `422` y no crea
  entrada.
- **ABI desconocida:** se registra como `unknown` y se pide confirmación antes de
  instalar.
- **Mismo SHA-256 en otra ruta:** se conserva una sola entrada y se actualiza la
  ruta si la anterior desapareció.
- **Firma distinta con mismo paquete:** advertencia, no bloqueo; el usuario
  decide.

## Pruebas

- Parseo de nombres válidos e inválidos.
- `aapt` simulado con fixture de salida real.
- Deduplicación por SHA-256.
- Detección de `versionCode` no creciente contra un `dumpsys` simulado.
- Cambio de huella de firma.
- `prune` con archivos presentes y ausentes.
