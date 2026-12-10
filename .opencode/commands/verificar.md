---
description: Ejecuta la verificación completa de PocketDeploy
agent: general
---

Ejecuta la verificación de PocketDeploy:

```bash
npm run docs:audit
node --test
```

- Si un comando falla, muestra el error real, el archivo y la causa.
- No ocultes fallos ni los resumas como “la acción no se pudo completar”.
- No corrijas nada sin pedir confirmación.
- Si hay un dispositivo conectado y la fase toca ADB, ejecuta además:

```bash
pocketdeploy doctor --serial <serial>
pocketdeploy install --serial <serial> --latest
pocketdeploy shot --serial <serial>
```

- Si la fase toca la web, abre la página de escritorio y la móvil y comprueba
  descarga, QR y estados.
- Al final, entrega una tabla con comando, resultado y duración aproximada.
