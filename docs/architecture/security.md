# Seguridad

**Cuándo leer:** al exponer el servidor, cambiar el token, añadir una ruta de
escritura, publicar builds o revisar riesgos antes de una fase.
**Resumen:** PocketDeploy es una herramienta de desarrollo en LAN. Su seguridad
se basa en el alcance local, un token compartido, la integridad por SHA-256 y la
honestidad sobre los límites de MIUI.
**Secciones:** Modelo de amenaza · Controles · APK de desarrollo · Token ·
Datos · Prácticas prohibidas · Checklist.

## Modelo de amenaza

Activos:

- los APK y sus metadatos;
- el token de acceso;
- el control del dispositivo por ADB;
- los logs y capturas.

Amenazas realistas:

- un vecino de la LAN abre el panel o descarga builds;
- un enlace con token se comparte por error;
- un APK corrupto o cambiado se instala como si fuera el build esperado;
- un comando instala en el dispositivo equivocado;
- un log imprime rutas o tokens sensibles;
- un build de desarrollo se confunde con uno publicable.

No es un modelo de amenaza de Internet ni de multiusuario. No hay que diseñar
para un atacante con acceso físico a la PC.

## Controles

- **Alcance LAN:** no se abre el puerto en el router ni se publica el servidor.
- **Token:** obligatorio para escrituras y descargas; cookie `HttpOnly` tras la
  primera visita.
- **Sin listado anónimo:** no se enumeran builds sin token.
- **Integridad:** SHA-256 en el registro y en la ficha del build.
- **Firma:** se guarda la huella del certificado y se advierte si cambia.
- **Compatibilidad:** paquete, `versionCode` y ABI se comprueban antes de
  instalar.
- **Selección explícita:** con varios dispositivos, `--serial` es obligatorio.
- **Logs:** no imprimen token, cookies ni claves.
- **Datos fuera de git:** `data/` y los APK no se versionan.

## APK de desarrollo

- Los builds locales de Expo suelen estar firmados con la clave debug. Sirven
  para probar, no para publicar.
- La misma firma debe conservarse entre builds para actualizar sin desinstalar.
- Un cambio de firma puede obligar a borrar datos de la app.
- El gestor no valida que el APK sea “seguro”; solo describe su identidad y su
  compatibilidad.
- No se suben APK a servicios externos ni se envían por correo.

## Token

- Se genera con `crypto.randomBytes` en el primer arranque.
- Se guarda en `$XDG_CONFIG_HOME/pocketdeploy/config.json` con permisos de
  usuario.
- Se puede rotar con `pocketdeploy token --rotate`; los enlaces antiguos dejan de
  funcionar.
- No se imprime en la salida normal; `token --show` es explícito.
- El QR contiene el token; no se comparte fuera de la red de confianza.
- Si se filtra, rotar y volver a generar los QR.

## Datos

- `data/` no se versiona.
- `builds.json` conserva solo metadatos; los APK pueden podarse.
- Las capturas y logs van a `/tmp/opencode` o a una carpeta temporal, no al
  repositorio.
- `prune` no borra archivos sin confirmación.
- El servidor no recopila telemetría ni envía nada a Internet.

## Prácticas prohibidas

- Root, Magisk, Xposed o parches del sistema.
- Saltar la verificación de firma o de permisos de MIUI.
- Automatizar “instalar apps desconocidas”, accesibilidad o administradores de
  dispositivo sin consentimiento explícito.
- Exponer el servidor a Internet o a una red pública.
- Guardar claves privadas, contraseñas o tokens en el repositorio.
- Instalar en varios dispositivos sin confirmación.

## Checklist

- [ ] El servidor escucha solo en la LAN prevista.
- [ ] El token no aparece en logs ni en capturas.
- [ ] Las rutas de escritura exigen token.
- [ ] Las descargas usan el MIME correcto.
- [ ] El build tiene SHA-256 y ficha legible.
- [ ] La firma se comparó con el build anterior.
- [ ] El `versionCode` es mayor que el instalado.
- [ ] La ABI coincide con el dispositivo.
- [ ] Las capturas y logs quedaron fuera del repositorio.
