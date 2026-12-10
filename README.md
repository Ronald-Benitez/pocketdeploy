# PocketDeploy

Gestor local de paquetes y actualizaciones Android para la PC. Indexa los APK
que produce un proyecto, los sirve por LAN y opera el teléfono por ADB. El
teléfono no necesita instalar nada para descargar: escanea un QR, abre una página
y pulsa instalar.

Nació para resolver dos fricciones concretas del desarrollo de PocketTool:

- instalar el APK una y otra vez por USB, con el diálogo de MIUI que deniega la
  instalación si nadie lo acepta;
- pasarse el APK por WhatsApp al teléfono personal para probarlo.

## Estado

**Fase 0 — Base documental:** finalizada el 2026-12-09.
**Fase 1 — MVP de distribución:** finalizada el 2026-12-09.
**Fase activa:** no hay; siguiente: Fase 2 — MIUI y operación robusta.

El estado, la fase activa y el histórico viven en
[`docs/phases.md`](docs/phases.md).

## Qué hace

- **Registro de builds:** lee `dist/apk-local/*.apk` (o cualquier carpeta) y
  extrae paquete, `versionCode`, `versionName`, ABI, tamaño, SHA-256 y notas.
- **Multi-proyecto:** convive con varios paquetes y proyectos en el mismo
  registro; instala, lanza y filtra por `package` sin asumir una app concreta.
  Cada dispositivo recuerda el último paquete instalado.
- **Servidor local:** web de escritorio y página móvil, con QR por build y
  descarga directa.
- **Frente USB:** detecta el teléfono conectado, instala, lanza la app, captura
  la pantalla y lee `logcat`.
- **Frente QR:** el teléfono personal descarga por Wi-Fi desde la PC. Sin USB,
  sin WhatsApp y sin instalar un gestor en el teléfono.
- **Doctor de MIUI:** detecta `INSTALL_FAILED_USER_RESTRICTED` y guía para
  limpiar la lista de instalaciones rechazadas y activar la depuración segura.
- **Interfaz para agentes:** CLI primero; API HTTP y, más adelante, un servidor
  MCP como envoltorio de los mismos comandos.

## Qué funciona hoy

- Registro de APK con metadatos de `aapt`, firma de `apksigner`, SHA-256 y
  fallback al nombre del archivo.
- CLI: `add`, `list`, `serve`, `watch`, `devices`, `install`, `launch`, `shot`,
  `logs`, `doctor`, `qr`, `prune` y `token`.
- Servidor con token, panel de escritorio, página móvil y QR por build.
- ADB: detección de dispositivos, doctor de MIUI, instalación, lanzamiento,
  captura y `logcat`.
- `install --dry-run` para comprobar paquete, versión y ABI antes de tocar el
  teléfono.
- 30 pruebas unitarias y de integración con `npm test`.
- Smoke test completado: `vc84` instalado y lanzado por USB en el POCO, y
  descarga por QR confirmada en el teléfono personal.
- Hallazgo ajeno resuelto: PocketTool `vc84` abría en blanco; se corrigió en su
  Fase 34 (`SafeAreaProvider` + parche de Expo Router). El gestor no era la
  causa.

## Dos frentes

```
Proyecto/dist/apk-local/*.apk     ← cualquier app Android
        │  watch o `pocketdeploy add`
        ▼
  PocketDeploy (Node en la PC)
  ├─ registro multi-paquete + metadatos + SHA-256
  ├─ web + QR + descarga
  └─ adb: install, launch, screenshot, logcat
        │
        ├── USB ──▶ dispositivo de pruebas (instalación desatendida con ajustes)
        └── LAN ──▶ teléfono personal (QR + descarga + un toque)
```

## Tecnología

- Node 22, sin framework y sin Docker.
- Web en HTML/CSS/JS puro.
- `adb` del Android SDK para el frente USB.
- `aapt`/`apksigner` cuando estén disponibles para enriquecer metadatos.
- Dependencias mínimas: generador de QR y poco más.

## Documentación

- [Índice y contrato documental](docs/README.md)
- [Estado e histórico de fases](docs/phases.md)
- [Arquitectura](docs/architecture/overview.md)
- [CLI](docs/architecture/cli.md)
- [Servidor y API](docs/architecture/server.md)
- [APK y metadatos](docs/architecture/apk.md)
- [Dispositivos, ADB y MIUI](docs/architecture/devices.md)
- [Red, QR y web](docs/architecture/network.md)
- [Seguridad](docs/architecture/security.md)
- [Integración con proyectos](docs/architecture/integration.md)
- [Diseño de la web](docs/design/overview.md)
- [Plan de la Fase 1](docs/plans/fase-01-mvp-distribucion.md)
- [Histórico](docs/legacy/README.md)

## Ejecutar

```bash
npm install
npm link                    # deja `pocketdeploy` en PATH (opcional)

pocketdeploy add /ruta/a/MiApp-1.0.0-vc10-arm64-v8a.apk --notes "Prueba"
pocketdeploy serve          # http://<ip-lan>:8787
pocketdeploy devices
pocketdeploy install --latest --serial <serial>
```

`serve` imprime la URL del panel, la página móvil y el token. `data/` guarda la
configuración y el registro, y no se versiona. Sin `npm link`, usa
`node bin/pocketdeploy.js <comando>`.

Comandos útiles:

```bash
pocketdeploy doctor --serial <serial> --build <id>
pocketdeploy install <id> --serial <serial> --dry-run
pocketdeploy shot --serial <serial>
pocketdeploy logs --serial <serial> --lines 200
pocketdeploy qr <id> --out qr.svg
```

## Verificación

```bash
npm run docs:audit
npm test
```

El smoke test real se define en la
[Fase 1](docs/plans/fase-01-mvp-distribucion.md).

## Seguridad y MIUI

- El servidor es solo para LAN y exige token en las rutas de escritura y
  descarga. No lo expongas a Internet.
- Los APK de desarrollo suelen estar firmados con la clave debug de Expo. No
  sirven para publicar y deben conservar la misma firma para actualizar.
- En MIUI, la instalación desatendida no está garantizada. El camino fiable es
  configurar el teléfono una vez y, si hace falta, pulsar el diálogo. En el
  teléfono personal, un toque manual tras el QR es el comportamiento esperado.

## Relación con los proyectos

PocketDeploy es un proyecto independiente y agnóstico. Cualquier app Android
puede publicar sus builds y probarlos en el teléfono; PocketTool es el primer
consumidor, no un requisito. La integración es por archivos, CLI y HTTP: un flag
`apk-local --publish`, un watcher sobre `dist/apk-local` o una llamada a la API.
El gestor no importa código de la app ni asume su paquete.
