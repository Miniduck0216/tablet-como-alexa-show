/* Turns a Spanish sentence into {do: ..., ...}. No side effects, so it can be tested with Node. */
(function (root) {
  const UNITS = { cero:0, un:1, uno:1, una:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8, nueve:9, diez:10,
    once:11, doce:12, trece:13, catorce:14, quince:15, dieciseis:16, diecisiete:17, dieciocho:18, diecinueve:19, veinte:20,
    veintiun:21, veintiuno:21, veintiuna:21, veintidos:22, veintitres:23, veinticuatro:24, veinticinco:25, veintiseis:26,
    veintisiete:27, veintiocho:28, veintinueve:29 };
  const TENS = { treinta:30, cuarenta:40, cincuenta:50, sesenta:60, setenta:70, ochenta:80, noventa:90 };
  const DAYS = { domingo:0, lunes:1, martes:2, miercoles:3, jueves:4, viernes:5, sabado:6 };

  // Same length as the input, so positions found in the plain text also cut the original one.
  const plain = s => s.toLowerCase().replace(/[áàä]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i').replace(/[óò]/g, 'o').replace(/[úùü]/g, 'u').replace(/ñ/g, 'n');

  function digits(s) {
    s = s.replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?: y (un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?\b/g,
      (_, t, u) => TENS[t] + (u ? UNITS[u] : 0));
    s = s.replace(/\bcien\b/g, '100');
    return s.replace(/[a-z]+/g, w => (w in UNITS ? UNITS[w] : w));
  }

  // "1 hora y media", "10 minutos y 30 segundos", "media hora", "3 cuartos de hora"
  function duration(t) {
    let sec = 0, m, rest = t;
    const cut = r => { const x = rest.match(r); if (x) rest = rest.replace(x[0], ' '); return x; };
    if ((m = cut(/\b3 cuartos de hora\b/))) sec += 2700;
    if ((m = cut(/\bcuarto de hora\b/))) sec += 900;
    if ((m = cut(/\bmedia hora\b/))) sec += 1800;
    if ((m = cut(/\bmedio minuto\b/))) sec += 30;
    if ((m = cut(/\b(\d+) horas?(?: y (media|cuarto))?\b/))) sec += m[1] * 3600 + (m[2] === 'media' ? 1800 : m[2] ? 900 : 0);
    if ((m = cut(/\b(\d+) (?:minutos?|min)(?: y (medio))?\b/))) sec += m[1] * 60 + (m[2] ? 30 : 0);
    if ((m = cut(/\b(\d+) (?:segundos?|seg)\b/))) sec += +m[1];
    return sec;
  }

  // Time of day. halfDay is true when it was not said whether it is morning or night.
  function clock(t) {
    let h, min = 0, m;
    if (/\ba(?:l)? (?:el )?mediodia\b/.test(t)) return { h: 12, min: 0 };
    if (/\ba (?:la )?medianoche\b/.test(t)) return { h: 0, min: 0 };
    if ((m = t.match(/\b(?:las?|para las?) (\d{1,2})(?:(?::|\.| y | con | )(\d{1,2}|media|cuarto)\b)?(?: menos (\d{1,2}|cuarto))?/)) ||
        (m = t.match(/\b(\d{1,2}):(\d{2})\b/))) {
      h = +m[1];
      min = m[2] === 'media' ? 30 : m[2] === 'cuarto' ? 15 : +(m[2] || 0);
      if (m[3]) { h = (h + 23) % 24; min = 60 - (m[3] === 'cuarto' ? 15 : +m[3]); }
    } else return null;
    if (h > 23 || min > 59) return null;
    const am = /\b(?:de|por|en) la (?:manana|madrugada)\b|\ba\.? ?m\b/.test(t), pm = /\b(?:de|por|en) la (?:tarde|noche)\b|\bp\.? ?m\b/.test(t);
    const night = /\b(?:de|por|en) la noche\b/.test(t);
    if (pm && h < 12 && h > 0) h += 12;
    else if (night && h === 12) h = 0;
    else if (am && h === 12) h = 0;
    return { h, min, halfDay: !am && !pm && h > 0 && h <= 12 };
  }

  function weekdays(t) {
    if (/\b(todos los dias|cada dia|diari[oa]|diariamente)\b/.test(t)) return [0, 1, 2, 3, 4, 5, 6];
    if (/\b(lunes a viernes|entre semana|dias laborables|dias de semana)\b/.test(t)) return [1, 2, 3, 4, 5];
    if (/\b(fines? de semana)\b/.test(t)) return [6, 0];
    if (!/\b(todos los|cada|los)\b/.test(t)) return [];
    return Object.keys(DAYS).filter(d => new RegExp('\\b' + d + 's?\\b').test(t)).map(d => DAYS[d]);
  }

  // Absolute moment for a reminder or one-off alarm
  function moment(t, now, assumeMorning) {
    const c = clock(t);
    if (!c) return null;
    const noPart = t.replace(/\b(?:de|por|en) la manana\b/g, ' ');
    const d = new Date(now);
    const at = (h, add) => { const x = new Date(d); x.setDate(x.getDate() + add); x.setHours(h, c.min, 0, 0); return x.getTime(); };
    let add = /\bpasado manana\b/.test(noPart) ? 2 : /\bmanana\b/.test(noPart) ? 1 : 0;
    const wd = Object.keys(DAYS).find(k => new RegExp('\\b' + k + '\\b').test(t));
    if (!add && wd) add = (DAYS[wd] - d.getDay() + 7) % 7 || (at(c.h, 0) > now ? 0 : 7);
    if (add) return at(c.h, add);
    const options = [at(c.h, 0), at(c.h, 1)];
    if (c.halfDay && !assumeMorning) options.push(at((c.h + 12) % 24, 0), at((c.h + 12) % 24, 1));
    return Math.min(...options.filter(x => x > now));
  }

  function parse(input, nowMs) {
    const now = nowMs || Date.now();
    const raw = input.trim().replace(/[¿?¡!]/g, '').replace(/[.,;]+$/, '').replace(/^(?:oye |hey |ok )?(?:alexa|panel)[, ]+/i, '').trim();
    const p = plain(raw), t = digits(p);
    const after = r => { const m = p.match(r); return m ? raw.slice(m.index + m[0].length).trim() : ''; };
    let m;
    if (!t) return { do: 'none' };

    if (/^(para|parate|detente|callate|silencio|basta|stop|apaga la alarma|para la alarma|deten la alarma)$/.test(t)) return { do: 'stop' };
    if (/\b(posponer|pospon|aplaza)\b/.test(t)) return { do: 'snooze', min: Math.round(duration(t) / 60) || 9 };

    // Timers
    if (/\btemporizador(es)?\b|\bcuenta atras\b|\bcronometro\b/.test(t)) {
      if (/\b(cancela|quita|borra|elimina|deten|para el|apaga)\b/.test(t)) return { do: 'timerCancel' };
      if (/\b(cuanto|queda|falta)\b/.test(t)) return { do: 'timerLeft' };
      const sec = duration(t);
      m = raw.match(/\bpara (?:el |la |los |las )?([^\d]+)$/i);
      return { do: 'timer', sec, label: m && !/minuto|hora|segundo/i.test(m[1]) ? m[1].trim() : '' };
    }
    if (/^(cuanto (queda|falta))$/.test(t)) return { do: 'timerLeft' };

    // Reminders
    if ((m = p.match(/^(?:recuerdame|recordarme|avisame|(?:pon|ponme|crea|anade|agrega)(?: un)? recordatorio)\b/))) {
      let text = raw.slice(m[0].length);
      const sec = duration(t), at = sec && /\b(en|dentro de)\b/.test(t) ? now + sec * 1000 : moment(t, now);
      const N = '(?:\\d+|media|medio|un[ao]?|cuarto|[a-záéíóú]+(?: y [a-záéíóú]+)?)';
      text = text
        .replace(new RegExp('\\b(?:en|dentro de) ' + N + '(?: cuartos? de)? (?:horas?|minutos?|segundos?)(?: y (?:media|medio|cuarto|' + N + ' (?:minutos?|segundos?)))?', 'i'), ' ')
        .replace(/\b(?:pasado )?(?:el )?mañana(?= |$)(?! por)/i, (x, i, s) => /(?:de|por|en) la $/i.test(s.slice(0, i)) ? x : ' ')
        .replace(/\b(?:a|para) las? (?:\d{1,2}(?:[:.]\d{2})?|[a-záéíóú]+)(?: y (?:media|cuarto|\d+|[a-záéíóú]+(?: y [a-záéíóú]+)?)| menos (?:cuarto|\d+|[a-záéíóú]+))?/i, ' ')
        .replace(/\b(?:de|por|en) la (?:mañana|tarde|noche|madrugada)|\b[ap]\.? ?m\b\.?|\bal? mediod[ií]a|\ba (?:la )?medianoche/gi, ' ')
        .replace(/\bel (?:pr[oó]ximo )?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/i, ' ')
        .replace(/\s+/g, ' ').trim().replace(/^(?:que|de que|de|para|hoy)\s+/i, '').replace(/\s+(?:hoy|que|de)$/i, '').trim();
      return { do: 'reminder', at, text };
    }

    // Alarms
    if (/\balarmas?\b|\bdespiertame\b|\bdespertador\b/.test(t)) {
      if (/\b(cancela|quita|borra|elimina|apaga|desactiva)\b/.test(t)) return { do: 'alarmCancel' };
      if (/\b(que alarmas|cuales|a que hora|tengo|muestra|ver)\b/.test(t)) return { do: 'alarmList' };
      const sec = duration(t);
      if (sec && /\b(en|dentro de)\b/.test(t)) return { do: 'alarmAt', at: now + sec * 1000 };
      const c = clock(t);
      if (!c) return { do: 'alarm', ask: true };
      const days = weekdays(t);
      if (days.length) return { do: 'alarm', h: c.h, min: c.min, days };
      return { do: 'alarmAt', at: moment(t, now, true) };
    }

    // Lists
    const LIST = /\s+(?:a|en) (?:la |mi )?lista(?: de (?:la )?compras?| de tareas| de pendientes)?$/;
    if (/\blista\b/.test(t)) {
      const list = /tarea|pendiente/.test(t) ? 'tareas' : 'compra';
      if ((m = p.match(/^(?:anade|agrega|pon|apunta|mete|anota)\s+(.+)$/)) && LIST.test(p)) {
        const body = raw.slice(raw.length - m[1].length).slice(0, m[1].search(LIST));
        return { do: 'listAdd', list, items: body.split(/\s*,\s*|\s+y\s+/i).filter(Boolean) };
      }
      if (/\b(vacia|borra|limpia)\b/.test(t)) return { do: 'listClear', list };
      return { do: 'listShow', list };
    }

    // Notifications
    if (/\b(notificacion(es)?|mensajes?|avisos)\b/.test(t))
      return { do: /\b(borra|elimina|limpia|descarta|quita)\b/.test(t) ? 'notifClear' : 'notifRead' };

    // Music and volume
    if (/\bvolumen\b/.test(t) || /^(sube|baja)(lo|le)?$/.test(t)) {
      if ((m = t.match(/\b(\d+)\b/)) && !/\b(sube|baja)\b/.test(t)) return { do: 'volume', to: Math.min(100, m[1] <= 10 && !/%|por ?ciento/.test(t) ? m[1] * 10 : +m[1]) };
      if (/\bmaximo\b/.test(t)) return { do: 'volume', to: 100 };
      return { do: 'volume', by: /\bbaja/.test(t) ? -15 : 15 };
    }
    if (/^(pausa|pausar|para la musica|deten la musica|quita la musica|pausa la musica)$/.test(t)) return { do: 'media', cmd: 'pause' };
    if (/\b(siguiente|proxima|salta)\b/.test(t) && !/evento|cita/.test(t)) return { do: 'media', cmd: 'next' };
    if (/\b(cancion anterior|la anterior|anterior)\b/.test(t)) return { do: 'media', cmd: 'prev' };
    if (/^(continua|reanuda|sigue|play|reproduce|pon musica|pon la musica)( la musica)?$/.test(t)) return { do: 'media', cmd: 'play' };
    if (/\b(que (cancion|musica|suena|esta sonando))\b/.test(t)) return { do: 'mediaWhat' };

    // Screen
    if (/\bbrillo\b/.test(t)) {
      if ((m = t.match(/\b(\d+)\b/))) return { do: 'brightness', to: Math.min(100, +m[1]) };
      return { do: 'brightness', by: /\bbaja/.test(t) ? -25 : 25 };
    }
    if (/\bno molestar\b/.test(t)) return { do: 'dnd', on: !/\b(quita|desactiva|apaga)\b/.test(t) };
    if (/\bmodo noche\b|\bbuenas noches\b/.test(t)) return { do: 'night', on: !/\b(quita|desactiva|apaga|sal)\b/.test(t) };

    // Information
    if (/\bque hora\b|^hora$|^dime la hora$/.test(t)) return { do: 'time' };
    if (/\bque (dia|fecha)\b|\bfecha de hoy\b/.test(t) && !/tiempo|lluev|clima/.test(t)) return { do: 'date' };
    if (/\b(tiempo|clima|temperatura|llover|llueve|lluvia|paraguas|frio|calor|pronostico)\b/.test(t))
      return { do: 'weather', day: /\bpasado manana\b/.test(t) ? 2 : /\bmanana\b/.test(t) ? 1 : 0 };
    if (/\b(agenda|calendario|eventos?|citas?|reunion(es)?)\b|\bque tengo\b/.test(t)) return { do: 'calendar', day: /\bmanana\b/.test(t) ? 1 : 0 };
    if (/\b(noticias|titulares)\b/.test(t)) return { do: 'news' };
    if ((m = t.replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*(mas|\+|menos|-|por|x|\*|entre|dividido (?:entre|por)|\/)\s*(\d+(?:\.\d+)?)/)) && /cuanto|calcula|^\d/.test(t)) {
      const a = +m[1], b = +m[3], o = m[2][0] === 'm' ? m[2] : m[2];
      const v = /^(mas|\+)$/.test(o) ? a + b : /^(menos|-)$/.test(o) ? a - b : /^(por|x|\*)$/.test(o) ? a * b : b ? a / b : null;
      return { do: 'calc', value: v === null ? null : Math.round(v * 1e6) / 1e6 };
    }
    if (/^(hola|buenos dias|buenas tardes)$/.test(t)) return { do: 'hello' };
    if (/\b(ayuda|que puedes hacer|que sabes hacer)\b/.test(t)) return { do: 'help' };

    if ((m = after(/^(?:abre|abrir|inicia|lanza)\s+(?:la app (?:de )?|la aplicacion (?:de )?)?/))) return { do: 'open', app: m };
    if ((m = after(/^(?:pon|ponme|reproduce|toca|escuchar|quiero escuchar)\s+(?:la cancion |musica de |canciones de |a )?/)))
      return { do: 'play', query: m.replace(/\s+en spotify$/i, '') };
    return { do: 'search', query: after(/^(?:busca|buscar)\s+(?:en google\s+)?/) || raw };
  }

  root.Commands = { parse, plain };
  if (typeof module !== 'undefined') module.exports = root.Commands;
})(typeof window === 'undefined' ? {} : window);
