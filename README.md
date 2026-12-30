# tablet-como-alexa-show

![Pantalla de inicio con datos de ejemplo](vista-previa.png)
Pantalla inteligente para tablet Android 11 o posterior, con una interfaz inspirada en el Echo Show 11: reloj, notificaciones, voz, alarmas, tiempo, agenda, música, listas, widgets y fotos. No es un producto de Amazon ni usa sus logotipos, su tipografía ni su servicio.

La música se muestra y se controla a través de la app que suena en la tablet (Spotify u otra). Hace falta el permiso de notificaciones; no se inicia sesión en Panel.

- `assets/`: interfaz. `commands.js` interpreta las órdenes de voz.
- `src/`: parte Android (notificaciones, alarmas, voz, música, calendario).
- `./build.sh`: genera `panel.apk`. Las herramientas necesarias están indicadas al principio del archivo.
- `panel.keystore` y `keystore.pass`: firma de la app. No están en el repositorio. Guárdalos aparte: sin ellos no se puede actualizar la app sin desinstalarla antes. Si faltan los dos, `build.sh` crea una firma nueva.
- Pruebas: `node test/commands.test.js` y `node test/ui.js carpeta_de_capturas`.

Conexiones a internet: Open-Meteo (tiempo y búsqueda de ciudad), BBC Mundo (titulares y sus fotos) y Wikimedia (foto del día). Las dos últimas se pueden desactivar.
El historial de canciones y las listas se guardan solo en la tablet.
La voz la procesa el servicio de reconocimiento de la tablet, normalmente el de Google.
Tipografía: Open Sans, licencia en `assets/opensans-LICENSE.txt`.
