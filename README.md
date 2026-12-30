# tablet-como-alexa-show

![Pantalla de inicio con datos de ejemplo](vista-previa.png)
Pantalla inteligente para tablet Android 11 o posterior: reloj, notificaciones, voz, alarmas, tiempo, agenda, música, listas y fotos.

- `assets/`: interfaz. `commands.js` interpreta las órdenes de voz.
- `src/`: parte Android (notificaciones, alarmas, voz, música, calendario).
- `./build.sh`: genera `panel.apk`. Las herramientas necesarias están indicadas al principio del archivo.
- `panel.keystore` y `keystore.pass`: firma de la app. No están en el repositorio. Guárdalos aparte: sin ellos no se puede actualizar la app sin desinstalarla antes. Si faltan los dos, `build.sh` crea una firma nueva.
- Pruebas: `node test/commands.test.js` y `node test/ui.js carpeta_de_capturas`.

Conexiones a internet: Open-Meteo (tiempo y búsqueda de ciudad) y BBC Mundo (titulares, se puede desactivar).
La voz la procesa el servicio de reconocimiento de la tablet, normalmente el de Google.
