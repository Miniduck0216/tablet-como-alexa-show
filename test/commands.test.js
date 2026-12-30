const { parse } = require('../assets/commands.js');
const assert = require('assert');
const now = new Date(2026, 11, 30, 15, 0, 0).getTime(); // Wednesday, 3 pm
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const cases = [
  ['Alexa, pon un temporizador de diez minutos', { do: 'timer', sec: 600, label: '' }],
  ['pon un temporizador de 1 hora y media para la pasta', { do: 'timer', sec: 5400, label: 'pasta' }],
  ['temporizador de cinco minutos y treinta segundos', { do: 'timer', sec: 330, label: '' }],
  ['temporizador de media hora', { do: 'timer', sec: 1800, label: '' }],
  ['temporizador de cuarenta y cinco minutos', { do: 'timer', sec: 2700, label: '' }],
  ['temporizador de tres cuartos de hora', { do: 'timer', sec: 2700, label: '' }],
  ['cancela el temporizador', { do: 'timerCancel' }],
  ['¿cuánto queda del temporizador?', { do: 'timerLeft' }],
  ['despiértame a las siete y media', { do: 'alarmAt', at: at(31, 7, 30) }],
  ['despiértame mañana a las 6:45', { do: 'alarmAt', at: at(31, 6, 45) }],
  ['pon una alarma a las ocho menos cuarto de la noche', { do: 'alarmAt', at: at(30, 19, 45) }],
  ['pon una alarma a las 5 de la tarde', { do: 'alarmAt', at: at(30, 17) }],
  ['alarma a las 7 de lunes a viernes', { do: 'alarm', h: 7, min: 0, days: [1, 2, 3, 4, 5] }],
  ['alarma a las 9 de la mañana los sábados', { do: 'alarm', h: 9, min: 0, days: [6] }],
  ['pon una alarma', { do: 'alarm', ask: true }],
  ['quita la alarma', { do: 'alarmCancel' }],
  ['¿qué alarmas tengo?', { do: 'alarmList' }],
  ['recuérdame sacar la basura a las ocho de la noche', { do: 'reminder', at: at(30, 20), text: 'sacar la basura' }],
  ['recuérdame en veinte minutos llamar a mamá', { do: 'reminder', at: now + 1200e3, text: 'llamar a mamá' }],
  ['recuérdame llamar al dentista mañana a las 9 y media de la mañana', { do: 'reminder', at: at(31, 9, 30), text: 'llamar al dentista' }],
  ['recuérdame a las 6 comprar pan', { do: 'reminder', at: at(30, 18), text: 'comprar pan' }],
  ['recuérdame regar las plantas', { do: 'reminder', at: null, text: 'regar las plantas' }],
  ['añade leche, huevos y pan a la lista de la compra', { do: 'listAdd', list: 'compra', items: ['leche', 'huevos', 'pan'] }],
  ['agrega pagar la luz a la lista de tareas', { do: 'listAdd', list: 'tareas', items: ['pagar la luz'] }],
  ['¿qué hay en mi lista?', { do: 'listShow', list: 'compra' }],
  ['lee mis notificaciones', { do: 'notifRead' }],
  ['borra las notificaciones', { do: 'notifClear' }],
  ['sube el volumen', { do: 'volume', by: 15 }],
  ['volumen al 5', { do: 'volume', to: 50 }],
  ['volumen al 40 por ciento', { do: 'volume', to: 40 }],
  ['siguiente canción', { do: 'media', cmd: 'next' }],
  ['pausa', { do: 'media', cmd: 'pause' }],
  ['pon música de Shakira', { do: 'play', query: 'Shakira' }],
  ['pon Bohemian Rhapsody en Spotify', { do: 'play', query: 'Bohemian Rhapsody' }],
  ['¿qué hora es?', { do: 'time' }],
  ['¿qué día es hoy?', { do: 'date' }],
  ['¿va a llover mañana?', { do: 'weather', day: 1 }],
  ['¿qué tiempo hace?', { do: 'weather', day: 0 }],
  ['¿qué tengo mañana?', { do: 'calendar', day: 1 }],
  ['noticias', { do: 'news' }],
  ['¿cuánto es doce por ocho?', { do: 'calc', value: 96 }],
  ['cuánto es 10 entre 4', { do: 'calc', value: 2.5 }],
  ['abre YouTube', { do: 'open', app: 'YouTube' }],
  ['activa no molestar', { do: 'dnd', on: true }],
  ['brillo al 40', { do: 'brightness', to: 40 }],
  ['para', { do: 'stop' }],
  ['quién descubrió América', { do: 'search', query: 'quién descubrió América' }],
];
let bad = 0;
for (const [say, want] of cases) {
  try { assert.deepStrictEqual(parse(say, now), want); }
  catch { bad++; console.log('FAIL', say, '\n  got ', JSON.stringify(parse(say, now)), '\n  want', JSON.stringify(want)); }
}
console.log(`${cases.length - bad}/${cases.length} ok`);
process.exit(bad ? 1 : 0);
