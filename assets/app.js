'use strict';
const N = window.Native, $ = s => document.querySelector(s);
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

/* ---------- settings ---------- */
const DEFAULTS = { city: null, unit: 'c', h24: null, chime: true, read: false, hide: false, muted: [], news: true, every: 60,
  night: 'light', from: '22:30', to: '07:00', bright: 80, color: 'auto', dnd: false, lists: { compra: [], tareas: [] }, setup: false };
let S = Object.assign({}, DEFAULTS, J(localStorage.panel, {}));
const save = () => { localStorage.panel = JSON.stringify(S); };

let st = J(N.state(), {}), notifs = J(N.notifications(), []), alarms = J(N.alarms(), []), events = [], media = null;
let wx = J(localStorage.wx, null), news = [], sheet = null, lux = null;

/* ---------- small DOM helpers: text always goes in as text, never as HTML ---------- */
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k in props || {}) {
    const v = props[k];
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const P = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', alarm: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M4 5l3-2.5M20 5l-3-2.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', apps: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  chat: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3.4"/>',
  next: '<path d="M6 6l9 6-9 6z" fill="currentColor"/><path d="M18 6v12"/>', prev: '<path d="M18 6l-9 6 9 6z" fill="currentColor"/><path d="M6 6v12"/>',
  moon: '<path d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z"/>', sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  vol: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', dnd: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1A3.6 3.6 0 0 1 17 18z"/>',
  part: '<circle cx="9" cy="8" r="3"/><path d="M9 2.6v.9M3.6 8h.9M5.2 4.2l.6.6M12.8 4.2l-.6.6"/><path d="M9 19a3.4 3.4 0 0 1-.2-6.8 4.7 4.7 0 0 1 9 .9A3 3 0 0 1 17.600 19z"/>',
  rain: '<path d="M7 14a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.600 1A3.600 3.600 0 0 1 17 14zM8 17.500l-1 3M12.500 17.500l-1 3M17 17.500l-1 3"/>',
  storm: '<path d="M7 14a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.600 1A3.600 3.600 0 0 1 17 14zM13 12l-3 5h4l-3 5"/>',
  snow: '<path d="M7 14a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.600 1A3.600 3.600 0 0 1 17 14zM8 18h.01M12 20h.01M16 18h.01M12 17h.01"/>',
  fog: '<path d="M7 12a3.500 3.500 0 0 1-.3-7 5 5 0 0 1 9.800 1A3 3 0 0 1 17 12M4 16h16M7 20h10"/>'
};
function ic(n) { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`; return t.content.firstChild; }
const img = (src, cls = '') => h('img' + cls, { src, alt: '', onerror: e => { e.target.style.visibility = 'hidden'; } });
const btn = (label, fn, main) => h('button.btn' + (main ? '.main' : ''), { onclick: fn }, label);
const iconBtn = (name, label, fn) => h('button.icon', { 'aria-label': label, onclick: fn }, ic(name));
const fill = (el, ...k) => el.replaceChildren(...k.flat(9).filter(Boolean));
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 3500); }

/* ---------- time ---------- */
const is24 = () => (S.h24 === null ? !!st.h24 : S.h24);
const pad = n => String(n).padStart(2, '0');
function hm(d) { d = new Date(d); const H = d.getHours(); return is24() ? [`${pad(H)}:${pad(d.getMinutes())}`, ''] : [`${H % 12 || 12}:${pad(d.getMinutes())}`, H < 12 ? 'a. m.' : 'p. m.']; }
const clockText = d => hm(d).join(' ').trim();
function spoken(d) { d = new Date(d); const H = d.getHours(), h1 = H % 12 || 12, m = d.getMinutes();
  const part = H < 1 ? 'de la noche' : H < 6 ? 'de la madrugada' : H < 12 ? 'de la mañana' : H < 13 ? 'del mediodía' : H < 20 ? 'de la tarde' : 'de la noche';
  return `${h1 === 1 ? 'la' : 'las'} ${h1}${m ? ' y ' + (m === 30 ? 'media' : m === 15 ? 'cuarto' : m) : ''} ${part}`; }
const dayStart = (n = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
function dayName(t) { const n = Math.round((new Date(t).setHours(0, 0, 0, 0) - dayStart()) / 864e5); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : new Date(t).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }); }
const longDate = d => new Date(d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
function left(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), H = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return H ? `${H}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; }
function lengthText(sec) { const H = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.round(sec % 60), a = [];
  if (H) a.push(H + (H === 1 ? ' hora' : ' horas')); if (m) a.push(m + (m === 1 ? ' minuto' : ' minutos')); if (s) a.push(s + (s === 1 ? ' segundo' : ' segundos'));
  return a.join(' y ') || '0 segundos'; }
function ago(t) { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : t >= dayStart() ? clockText(t) : new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' }); }

let lastMin = '';
function tick() {
  const now = new Date(), [t, ap] = hm(now), key = t + ap + now.getDate();
  if (key !== lastMin) {
    lastMin = key;
    for (const id of ['#clock', '#nclock']) fill($(id), t, ap && h('small', null, ap));
    $('#date').textContent = longDate(now);
    paint(); renderStack(); checkNight();
    if (sheet && ['alarms', 'weather'].includes(sheet.name) && !document.activeElement.matches('input')) redraw();
  }
  document.querySelectorAll('[data-until]').forEach(e => { e.textContent = left(e.dataset.until - Date.now()); });
}

/* ---------- colour: changes with the hour, or stays on the one chosen ---------- */
// name: [field, ink]
const COLORS = { alba: ['#efb9a6', '#2b1510'], cielo: ['#b9d3e4', '#0f2433'], naranja: ['#e7743a', '#22100a'], hoja: ['#5f8f63', '#0b1a0d'], sol: ['#f0c02f', '#211a04'], noche: ['#1b2947', '#f1e7cf'] };
const COLOR_NAMES = { auto: 'Según la hora', alba: 'Rosa', cielo: 'Azul', naranja: 'Naranja', hoja: 'Verde', sol: 'Amarillo', noche: 'Noche' };
function paint() {
  const H = new Date().getHours(), dark = H >= 20 || H < 6, c = COLORS[S.color] || COLORS[dark ? 'noche' : H < 9 ? 'alba' : H < 17 ? 'cielo' : 'naranja'];
  document.body.classList.toggle('dark', dark);
  document.body.classList.toggle('photos', st.photos > 0);
  document.body.style.setProperty('--field', c[0]); document.body.style.setProperty('--ink', c[1]);
}
let photoI = -1, photoOn = 0;
function nextPhoto() {
  const el = document.querySelectorAll('.photo');
  if (!st.photos) { el.forEach(e => e.classList.remove('on')); return; }
  let n = Math.floor(Math.random() * st.photos); if (n === photoI) n = (n + 1) % st.photos;
  photoI = n;
  const im = new Image();
  im.onload = () => { photoOn ^= 1; el[photoOn].style.backgroundImage = `url(${im.src})`; el[photoOn].classList.add('on'); el[photoOn ^ 1].classList.remove('on'); };
  im.src = 'photo/' + n;
}
let photoT;
function photoTimer() { clearInterval(photoT); photoT = setInterval(() => { if (!nightOn) nextPhoto(); }, S.every * 1000); }

/* ---------- internet: weather (Open-Meteo) and headlines (BBC Mundo) ---------- */
const waiting = {}; let seq = 0;
const get = url => new Promise((ok, no) => { const id = 'r' + ++seq; waiting[id] = [ok, no]; N.http(id, url); setTimeout(() => { if (waiting[id]) { delete waiting[id]; no(new Error('timeout')); } }, 30000); });
const WMO = c => c === 0 ? ['Despejado', 'sun'] : c <= 2 ? ['Algo nublado', 'part'] : c === 3 ? ['Nublado', 'cloud'] : c <= 48 ? ['Niebla', 'fog'] : c <= 57 ? ['Llovizna', 'rain'] :
  c <= 67 ? ['Lluvia', 'rain'] : c <= 77 ? ['Nieve', 'snow'] : c <= 82 ? ['Chubascos', 'rain'] : c <= 86 ? ['Nieve', 'snow'] : ['Tormenta', 'storm'];
const wIcon = (c, day = true) => { const e = ic(day ? WMO(c)[1] : { sun: 'moon', part: 'cloud' }[WMO(c)[1]] || WMO(c)[1]); e.setAttribute('class', 'wi'); return e; };
const deg = v => Math.round(v) + '°';
async function loadWeather() {
  if (!S.city) return;
  const { lat, lon } = S.city;
  try {
    const d = JSON.parse(await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timeformat=unixtime&timezone=auto${S.unit === 'f' ? '&temperature_unit=fahrenheit' : ''}`));
    if (!d.current || !d.daily) throw new Error('respuesta');
    d.got = Date.now(); wx = d; localStorage.wx = JSON.stringify(d); renderWeather(); if (sheet && sheet.name === 'weather') redraw();
  } catch (e) { console.warn('weather', e.message); setTimeout(loadWeather, 120000); }
}
async function loadNews() {
  if (!S.news) { news = []; return; }
  try {
    const x = new DOMParser().parseFromString(await get('https://feeds.bbci.co.uk/mundo/rss.xml'), 'text/xml');
    news = [...x.querySelectorAll('item > title')].slice(0, 12).map(t => t.textContent.trim()).filter(Boolean);
  } catch (e) { console.warn('news', e.message); }
}
const fresh = () => wx && Date.now() - wx.got < 6 * 36e5;
function renderWeather() {
  fill($('#weather'), !S.city ? [h('div', null, 'Elige tu ciudad')] : !fresh() ? [h('div', null, S.city.name, h('span', null, 'Tiempo no disponible'))] :
    [wIcon(wx.current.weather_code, wx.current.is_day), h('b', null, deg(wx.current.temperature_2m)), h('div', null, WMO(wx.current.weather_code)[0], h('span', null, S.city.name))]);
}

/* ---------- home ---------- */
const mine = () => notifs.filter(n => !S.muted.includes(n.pkg)).sort((a, b) => b.time - a.time);
const pending = () => alarms.filter(a => a.enabled !== false).sort((a, b) => a.at - b.at);
const pic = n => img(n.large ? 'large/' + encodeURIComponent(n.key) : 'icon/' + encodeURIComponent(n.pkg), '.pic');
function repeatText(a) { const d = a.days || []; if (!d.length) return ''; const s = [...d].sort().join('');
  return s === '0123456' ? 'Todos los días' : s === '12345' ? 'De lunes a viernes' : s === '06' ? 'Fines de semana' : [...d].sort((x, y) => (x + 6) % 7 - (y + 6) % 7).map(i => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][i]).join(', '); }

function renderStack() {
  const out = [], ns = mine(), soon = pending();
  for (const t of soon.filter(a => a.kind === 'timer')) out.push(h('div.card', null, h('h2', null, t.label || 'Temporizador', iconBtn('x', 'Cancelar temporizador', () => N.alarmDelete(t.id))), h('div.big', { 'data-until': t.at }, left(t.at - Date.now()))));
  if (media) out.push(h('div.card', null, h('div.music', null, media.art ? img('art/' + encodeURIComponent(media.title), '.pic') : img('icon/' + encodeURIComponent(media.pkg), '.pic'),
    h('div.grow.one', { onclick: () => N.openApp(media.pkg) }, h('b', null, media.title), h('span', null, media.artist || media.app),
      h('div.ctl', { onclick: e => e.stopPropagation() }, iconBtn('prev', 'Anterior', () => cmd('prev')), iconBtn(media.playing ? 'pause' : 'play', media.playing ? 'Pausar' : 'Reproducir', () => cmd('toggle')), iconBtn('next', 'Siguiente', () => cmd('next')))))));
  if (!st.notif) out.push(h('div.card', null, h('h2', null, 'Notificaciones'), h('p', { style: 'margin-bottom:.9rem;line-height:1.4' }, 'Panel necesita tu permiso para mostrar las notificaciones de la tablet.'), btn('Dar permiso', () => openSheet('setup'), true)));
  else if (ns.length) out.push(h('div.card', null, h('h2', null, ns.length === 1 ? '1 notificación' : ns.length + ' notificaciones'),
    ns.slice(0, 3).map(n => h('button.row', { onclick: () => openSheet('notifs') }, pic(n), h('div.grow.one', null, h('b', null, S.hide ? n.app : n.title || n.app), h('span', null, S.hide ? 'Toca para verla' : n.text)), h('div.when', null, ago(n.time))))));
  const ev = events.filter(e => e.end > Date.now()).slice(0, 3);
  if (ev.length) out.push(h('div.card', { onclick: () => openSheet('calendar') }, h('h2', null, 'Próximos eventos'), ev.map(e => h('div.row', null, h('div.grow.one.ev', { style: '--c:' + e.color }, h('b', null, e.title), h('span', null, eventTime(e)))))));
  const nx = soon.filter(a => a.kind !== 'timer' && a.at < dayStart(2)).slice(0, 2);
  if (nx.length) out.push(h('div.card', { onclick: () => openSheet('alarms') }, h('h2', null, 'Alarmas y recordatorios'), nx.map(a => h('div.row', null, ic(a.kind === 'alarm' ? 'alarm' : 'bell'), h('div.grow.one', null, h('b', null, a.label || 'Alarma')), h('div.when', null, (a.at >= dayStart(1) ? 'mañana ' : '') + clockText(a.at))))));
  const todo = S.lists.compra.filter(x => !x.done);
  if (todo.length) out.push(h('div.card', { onclick: () => openSheet('lists') }, h('h2', null, 'Lista de la compra'), h('p', { style: 'line-height:1.45;font-size:1.1rem' }, todo.slice(0, 6).map(x => x.text).join(', ') + (todo.length > 6 ? ` y ${todo.length - 6} más` : ''))));
  const y = $('#stack').scrollTop; fill($('#stack'), out); $('#stack').scrollTop = y;
  if (!out.length) fill($('#stack'), h('p.quiet', null, 'Nada pendiente.'));
  fill($('#dock'), [['mic', 'Hablar', listen], ['chat', 'Claude', openClaude], ['bell', 'Avisos', () => openSheet('notifs')], ['alarm', 'Alarmas', () => openSheet('alarms')], ['list', 'Listas', () => openSheet('lists')], ['apps', 'Apps', () => openSheet('apps')], ['gear', 'Controles', () => control(true)]]
    .map(([i, l, f]) => h('button' + (i === 'mic' ? '.mic' : ''), { onclick: f }, ic(i), h('span', null, l), i === 'bell' && ns.length ? h('i', null, ns.length > 99 ? '99+' : ns.length) : null)));
  $('#ninfo').textContent = [soon.find(a => a.kind === 'alarm') && 'Alarma a ' + spoken(soon.find(a => a.kind === 'alarm').at), ns.length && (ns.length === 1 ? '1 notificación' : ns.length + ' notificaciones')].filter(Boolean).join('  ·  ');
}
const eventTime = e => e.allDay ? `${dayName(allDayStart(e))}, todo el día` : `${dayName(e.begin)}, ${clockText(e.begin)}`;
// All-day events are stored at midnight UTC
const allDayStart = e => { const d = new Date(e.begin); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); };

const TIPS = ['Pon un temporizador de 10 minutos', 'Despiértame a las 7', '¿Va a llover mañana?', 'Lee mis notificaciones', 'Añade leche a la lista de la compra', 'Recuérdame en 20 minutos sacar la ropa', 'Pon música tranquila', '¿Qué tengo mañana?'];
let headI = -1;
function headline() {
  const items = [];
  if (fresh()) { const d = wx.daily, r = d.precipitation_probability_max; items.push(['Hoy', `${WMO(d.weather_code[0])[0]}, entre ${deg(d.temperature_2m_min[0])} y ${deg(d.temperature_2m_max[0])}${r[0] >= 30 ? `. Lluvia: ${r[0]} %` : ''}`]); items.push(['Mañana', `${WMO(d.weather_code[1])[0]}, entre ${deg(d.temperature_2m_min[1])} y ${deg(d.temperature_2m_max[1])}${r[1] >= 30 ? `. Lluvia: ${r[1]} %` : ''}`]); }
  const add = news.map(t => ['BBC Mundo', t]); add.forEach((a, i) => items.splice(i * 2 + 1, 0, a));
  items.push(['Toca el micrófono y di', `«${TIPS[Math.floor(Math.random() * TIPS.length)]}»`]);
  headI = (headI + 1) % items.length;
  const e = $('#headline'), [a, b] = items[headI]; e.style.opacity = 0;
  setTimeout(() => { fill(e, h('small', null, a), h('p', null, b)); e.style.opacity = 1; }, 500);
}

/* ---------- notifications ---------- */
let actx, bannerT;
function chime() {
  try { actx = actx || new AudioContext(); actx.resume(); const t = actx.currentTime + .03;
    [[659, 0], [988, .16]].forEach(([f, d]) => { for (const [mul, vol] of [[1, .22], [2, .05]]) { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f * mul; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(vol, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + 1.100); o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + 1.200); } });
  } catch (e) { console.warn(e); }
}
function onNotif(n) {
  notifs = notifs.filter(x => x.key !== n.key).concat(n); renderStack(); updateBar();
  if (sheet && sheet.name === 'notifs' && !typing()) redraw();
  if (!n.alert || S.muted.includes(n.pkg) || ((S.dnd || nightOn) && !n.call)) return;
  unseen = true; updateBar();
  if (S.chime) chime();
  if (S.read && !voiceBusy) setTimeout(() => N.speak(S.hide ? `Notificación de ${n.app}` : `${n.app}. ${n.title}. ${n.text}`.slice(0, 350)), 900);
  const close = () => { $('#banner').hidden = true; };
  fill($('#banner'), h('div.row', null, pic(n), h('div.grow', { onclick: () => { close(); openSheet('notifs'); } }, h('span', null, n.app), h('b', null, S.hide ? 'Nueva notificación' : n.title), !S.hide && h('p', null, n.text)), iconBtn('x', 'Cerrar aviso', close)),
    !S.hide && n.actions.some(a => n.call || a.reply) && h('div.acts', null, n.actions.filter(a => n.call || a.reply).slice(0, 3).map(a => btn(a.title, () => { close(); if (a.reply) openSheet('notifs', n.key); else act(n, n.actions.indexOf(a)); }))));
  const b = $('#banner'); b.hidden = false; b.style.animation = 'none'; b.offsetWidth; b.style.animation = '';
  clearTimeout(bannerT); bannerT = setTimeout(close, n.call ? 40000 : 10000);
}
function act(n, i, text) { if (!N.notifAct(n.key, i, text || '')) toast('La app no ha aceptado la acción'); else if (text) toast('Respuesta enviada'); }
let unseen = false;
function updateBar() { const b = $('#bar'); if (!mine().length) unseen = false; b.className = voiceBusy ? 'listen' : unseen && !nightOn ? 'notify' : ''; }
const typing = () => document.activeElement && document.activeElement.matches('input[type=text]');

/* ---------- sheets ---------- */
const TITLES = { notifs: 'Notificaciones', alarms: 'Alarmas y temporizadores', lists: 'Listas', apps: 'Aplicaciones', settings: 'Ajustes', weather: 'El tiempo', calendar: 'Agenda', setup: 'Configurar Panel' };
let idleT;
function openSheet(name, arg) { control(false); sheet = { name, arg }; if (name === 'notifs') { unseen = false; updateBar(); } $('#sheet').hidden = false; redraw(true); idle(); }
function closeSheet() { if (testing) { N.soundTest(testing, false); testing = null; clearTimeout(testT); } sheet = null; $('#sheet').hidden = true; fill($('#sheet')); renderStack(); }
function idle() { clearTimeout(idleT); if (sheet && !['settings', 'setup'].includes(sheet.name)) idleT = setTimeout(() => { if (typing()) idle(); else closeSheet(); }, 120000); }
function redraw(top) {
  if (!sheet) return;
  const old = $('#body'), y = old ? old.scrollTop : 0;
  fill($('#sheet'), h('header', null, iconBtn('back', 'Volver al inicio', closeSheet), h('h1', null, TITLES[sheet.name]), sheet.name === 'notifs' && mine().length > 0 && btn('Borrar todas', () => N.notifClear())), h('div', null));
  const b = $('#sheet').lastChild; b.id = 'body'; b.className = '';
  fill(b, VIEWS[sheet.name](sheet.arg)); if (!top) b.scrollTop = y;
}
const sw = (on, label, fn) => h('button.switch', { role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, onclick: e => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(v)); fn(v); } });
const setRow = (t, d, ...c) => h('div.set', null, h('div.grow', null, h('b', null, t), d && h('span', null, d)), ...c);
const chips = (opts, val, fn) => h('div.chips', { style: 'margin:0' }, opts.map(([v, l]) => h('button.chip' + (v === val ? '.on' : ''), { onclick: () => { fn(v); redraw(); } }, l)));

let testing = null, testT;
function testSound(slot) { clearTimeout(testT); const on = testing !== slot; N.soundTest(slot, on); testing = on ? slot : null; if (on) testT = setTimeout(() => { N.soundTest(slot, false); testing = null; if (sheet) redraw(); }, 15000); redraw(); }
function pickSound(slot, file) { clearTimeout(testT); testing = null; N.soundPick(slot, file); }
const range = (label, v, fn) => h('input', { type: 'range', min: 2, max: 100, value: v, 'aria-label': label, style: `--v:${v}%`, oninput: e => { e.target.style.setProperty('--v', e.target.value + '%'); fn(+e.target.value); } });
const soundRows = () => [['alarm', 'Sonido de alarmas y recordatorios'], ['timer', 'Sonido de temporizadores']].map(([k, t]) => setRow(t, (st.sounds && st.sounds[k]) || 'El predeterminado de la tablet', btn(testing === k ? 'Parar' : 'Escuchar', () => testSound(k)), btn('Usar un archivo', () => pickSound(k, true)), btn('Cambiar', () => pickSound(k, false), true)))
  .concat(setRow('Volumen de las alarmas', 'No depende del volumen de la música.', range('Volumen de las alarmas', st.alarmVolume, v => { st.alarmVolume = v; N.alarmVolume(v); })));
let draft = { days: [], time: '07:00' }, listName = 'compra', cityHits = null;
const VIEWS = {
  notifs(focus) {
    if (!st.notif) return [h('p.empty', null, 'Panel todavía no tiene permiso para leer las notificaciones.'), btn('Dar permiso', () => openSheet('setup'), true)];
    const ns = mine(); if (!ns.length) return h('p.empty', null, 'No tienes notificaciones. Aquí aparecerán los avisos que lleguen a la tablet.');
    return ns.map(n => {
      const ri = n.actions.findIndex(a => a.reply), inp = ri >= 0 && h('input', { type: 'text', placeholder: 'Responder', 'aria-label': 'Responder a ' + n.title });
      const send = () => { if (inp.value.trim()) { act(n, ri, inp.value.trim()); inp.value = ''; inp.blur(); } };
      if (inp) { inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); }); if (focus === n.key) { setTimeout(() => inp.focus(), 300); sheet.arg = null; } }
      return h('div.item', null, h('div.row', { style: 'align-items:flex-start' }, pic(n), h('div.grow', null, h('span', null, `${n.app}, ${ago(n.time)}`), h('b', null, n.title), h('p', null, n.text)), !n.call && iconBtn('x', 'Descartar', () => N.notifDismiss(n.key))),
        inp && h('div.line', { style: 'margin:.8rem 0 0' }, inp, btn('Enviar', send, true)),
        h('div.acts', null, btn('Abrir', () => { if (!N.notifOpen(n.key) && !N.openApp(n.pkg)) toast('No se puede abrir esta notificación'); }), n.actions.map((a, i) => !a.reply && btn(a.title, () => act(n, i))), btn('Leer en voz alta', () => N.speak(`${n.title}. ${n.text}`)),
          btn('Silenciar ' + n.app, () => { S.muted.push(n.pkg); save(); toast(`${n.app} silenciada. Puedes cambiarlo en Ajustes.`); redraw(); })));
    });
  },
  alarms() {
    const timers = alarms.filter(a => a.kind === 'timer').sort((a, b) => a.at - b.at), al = alarms.filter(a => a.kind === 'alarm').sort((a, b) => a.hour * 60 + a.min - b.hour * 60 - b.min || a.at - b.at), re = alarms.filter(a => a.kind === 'reminder').sort((a, b) => a.at - b.at);
    const time = h('input', { type: 'time', value: draft.time, 'aria-label': 'Hora de la alarma', style: 'flex:none', onchange: e => { draft.time = e.target.value; } });
    return [h('h3', null, 'Temporizadores'), h('div.chips', null, [1, 3, 5, 10, 15, 30, 60].map(m => h('button.chip', { onclick: () => addTimer(m * 60) }, m === 60 ? '1 h' : m + ' min'))),
      timers.map(t => h('div.item.row', { style: 'padding:1rem 0' }, h('div.grow', null, h('div.big', { 'data-until': t.at }, left(t.at - Date.now())), t.label && h('span', null, t.label)), btn('Cancelar', () => N.alarmDelete(t.id)))),
      h('h3', null, 'Alarmas'), h('div.line', null, time, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l, i) => { const d = (i + 1) % 7; return h('button.chip' + (draft.days.includes(d) ? '.on' : ''), { 'aria-label': ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][i], onclick: () => { draft.days = draft.days.includes(d) ? draft.days.filter(x => x !== d) : [...draft.days, d]; redraw(); } }, l); }),
        btn('Añadir alarma', () => { if (!time.value) return; const [H, m] = time.value.split(':').map(Number); addAlarm(H, m, draft.days); draft.days = []; }, true)),
      al.map(a => h('div.item.row', { style: 'padding:1rem 0' }, h('div.grow', null, h('div.big', null, clockText(new Date().setHours(a.hour, a.min))), h('span', null, a.enabled === false ? 'Desactivada' : repeatText(a) || 'Suena ' + dayName(a.at))), sw(a.enabled !== false, 'Activar alarma', v => N.alarmSave(JSON.stringify({ ...a, enabled: v }))), iconBtn('x', 'Borrar alarma', () => N.alarmDelete(a.id)))),
      re.length > 0 && h('h3', null, 'Recordatorios'), re.map(a => h('div.item.row', { style: 'padding:1rem 0' }, h('div.grow', null, h('b', null, a.label), h('span', null, `${dayName(a.at)}, ${clockText(a.at)}`)), iconBtn('x', 'Borrar recordatorio', () => N.alarmDelete(a.id)))), h('h3', null, 'Sonido'), soundRows()];
  },
  lists() {
    const L = S.lists[listName], ch = () => { save(); redraw(); };
    const inp = h('input', { type: 'text', placeholder: listName === 'compra' ? 'Añadir a la compra' : 'Añadir una tarea', 'aria-label': 'Añadir a la lista' });
    const add = () => { if (inp.value.trim()) { L.push({ text: inp.value.trim(), done: false }); ch(); $('#body input').focus(); } };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    return [h('div.line', null, chips([['compra', 'Compra'], ['tareas', 'Tareas']], listName, v => { listName = v; })), h('div.line', null, inp, btn('Añadir', add, true)),
      !L.length && h('p.empty', null, 'La lista está vacía. También puedes tocar el micrófono y decir «añade leche a la lista de la compra».'),
      L.map((x, i) => h('div.set' + (x.done ? '.done' : ''), null, h('button.row', { style: 'padding:0', 'aria-pressed': String(x.done), onclick: () => { x.done = !x.done; ch(); } }, h('span.check', null, x.done && ic('check')), h('div.grow', null, h('b', null, x.text))), iconBtn('x', 'Quitar ' + x.text, () => { L.splice(i, 1); ch(); }))),
      L.some(x => x.done) && h('div.acts', null, btn('Quitar lo marcado', () => { S.lists[listName] = L.filter(x => !x.done); ch(); }))];
  },
  apps() { return h('div.apps', null, J(N.apps(), []).sort((a, b) => a.label.localeCompare(b.label, 'es')).map(a => h('button.tile', { onclick: () => N.openApp(a.pkg) || toast('No se ha podido abrir') }, img('icon/' + encodeURIComponent(a.pkg)), a.label))); },
  weather() {
    if (!S.city) return [h('p.empty', null, 'Elige tu ciudad en Ajustes para ver el tiempo.'), btn('Elegir ciudad', () => openSheet('settings'), true)];
    if (!wx) return h('p.empty', null, 'Todavía no hay datos. Comprueba la conexión de la tablet; Panel lo volverá a intentar solo.');
    const c = wx.current, H = wx.hourly, D = wx.daily, i0 = Math.max(0, H.time.findIndex(t => t * 1000 > Date.now() - 36e5));
    return [h('div.row', { style: 'gap:1.6rem;margin-bottom:1.6rem' }, h('div.big', { style: 'font-size:5.5rem' }, deg(c.temperature_2m)), h('div.grow', null, h('b', { style: 'font-size:1.6rem' }, `${WMO(c.weather_code)[0]} en ${S.city.name}`), h('span', { style: 'font-size:1.2rem' }, `Sensación de ${deg(c.apparent_temperature)}. Actualizado a las ${clockText(wx.got)}. Datos de Open-Meteo.com.`))),
      h('h3', null, 'Próximas horas'), h('div.hours', null, H.time.slice(i0, i0 + 24).map((t, j) => h('div', null, h('div.dim', null, is24() ? pad(new Date(t * 1000).getHours()) + ' h' : hm(t * 1000).join(' ').replace(':00', '')), wIcon(H.weather_code[i0 + j], H.is_day[i0 + j]), h('b', null, deg(H.temperature_2m[i0 + j])), h('div.wet', null, H.precipitation_probability[i0 + j] + ' %')))),
      h('h3', null, 'Esta semana'), h('div.days', null, D.time.map((t, i) => h('div', null, i === 0 ? 'Hoy' : new Date(t * 1000).toLocaleDateString('es', { weekday: 'short' }), h('div', null, wIcon(D.weather_code[i])), h('b', null, deg(D.temperature_2m_max[i])), h('div.dim', null, deg(D.temperature_2m_min[i])), h('div.wet', null, D.precipitation_probability_max[i] + ' %'))))];
  },
  calendar() {
    if (!st.cal) return [h('p.empty', null, 'Panel necesita permiso para leer el calendario de la tablet.'), btn('Dar permiso', () => N.request('cal'), true)];
    if (!events.length) return h('p.empty', null, 'No hay eventos en los próximos 7 días.');
    let last = ''; return events.map(e => { const t = e.allDay ? allDayStart(e) : e.begin, d = dayName(Math.max(t, dayStart())), hd = d !== last && h('h3', null, d[0].toUpperCase() + d.slice(1)); last = d;
      return [hd, h('div.item', null, h('div.grow.ev', { style: '--c:' + e.color }, h('b', null, e.title), h('span', null, (e.allDay ? 'Todo el día' : `${clockText(e.begin)} a ${clockText(e.end)}`) + (e.place ? `, ${e.place}` : ''))))]; });
  },
  setup() {
    const ok = x => x ? h('span.check', { style: 'background:var(--text);border-color:var(--text);color:var(--panel)' }, ic('check')) : null;
    const r = (t, d, on, what) => setRow(t, d, on ? ok(true) : btn('Permitir', () => N.request(what), true));
    return [h('p', { style: 'font-size:1.2rem;line-height:1.5;margin-bottom:1rem' }, 'Da los permisos que quieras usar. Puedes cambiarlos más tarde en Ajustes.'),
      r('Notificaciones', 'Para mostrar los avisos y la música que suena. Activa «Panel» en la lista que se abre.', st.notif, 'notif'),
      !st.notif && setRow('¿Android no te deja activarlo?', 'Si sale «Ajuste restringido», entra aquí, toca los tres puntos de arriba, elige «Permitir ajustes restringidos» y vuelve a intentarlo.', btn('Información de la app', () => N.request('app'))),
      r('Micrófono', 'Para hablarle a Panel. Solo escucha cuando tocas el micrófono.', st.mic, 'mic'), r('Calendario', 'Para mostrar tus próximos eventos.', st.cal, 'cal'), r('Avisos de alarma', 'Para que las alarmas se vean aunque estés en otra app.', st.post, 'post'),
      h('h3', null, 'Ciudad'), cityPicker(), h('div.acts', null, btn('Listo', () => { S.setup = true; save(); closeSheet(); }, true))];
  },
  settings() {
    const set = (k, v) => { S[k] = v; save(); renderStack(); };
    return [h('h3', null, 'Permisos y ciudad'), setRow('Permisos', [st.notif && 'notificaciones', st.mic && 'micrófono', st.cal && 'calendario'].filter(Boolean).join(', ') || 'Ninguno concedido', btn('Revisar', () => openSheet('setup'))), h('div', { style: 'padding:1rem 0' }, cityPicker()),
      setRow('Temperatura', null, chips([['c', '°C'], ['f', '°F']], S.unit, v => { set('unit', v); loadWeather(); })), setRow('Formato de hora', null, chips([[false, '12 h'], [true, '24 h']], is24(), v => { set('h24', v); lastMin = ''; tick(); })),
      h('h3', null, 'Notificaciones'), setRow('Sonido al llegar', 'Usa el volumen de multimedia.', sw(S.chime, 'Sonido al llegar', v => { set('chime', v); if (v) chime(); })), setRow('Leer en voz alta', 'Dice quién escribe y el mensaje.', sw(S.read, 'Leer en voz alta', v => set('read', v))), setRow('Ocultar el contenido', 'En la pantalla de inicio solo se ve el nombre de la app.', sw(S.hide, 'Ocultar el contenido', v => set('hide', v))),
      S.muted.map(p => { const a = J(N.apps(), []).find(x => x.pkg === p); return setRow(a ? a.label : p, 'Silenciada', btn('Volver a avisar', () => { set('muted', S.muted.filter(x => x !== p)); redraw(); })); }),
      h('h3', null, 'Alarmas'), soundRows(),
      h('h3', null, 'Aspecto'), setRow('Color del reloj', st.photos ? 'Se ve cuando quitas tus fotos.' : null, h('div.chips', { style: 'margin:0' }, Object.keys(COLOR_NAMES).map(k => h('button.chip' + (S.color === k ? '.on' : ''), { onclick: () => { set('color', k); paint(); redraw(); } }, COLORS[k] && h('span.swatch', { style: 'background:' + COLORS[k][0] }), COLOR_NAMES[k])))), setRow('Tus fotos', st.photos ? `${st.photos} ${st.photos === 1 ? 'foto elegida' : 'fotos elegidas'}` : 'Ponlas detrás del reloj.', st.photos > 0 && btn('Quitar', () => { N.clearPhotos(); st.photos = 0; nextPhoto(); paint(); redraw(); }), btn('Elegir fotos', () => N.pickPhotos(), true)), st.photos > 1 && setRow('Cambiar de foto', null, chips([[30, '30 s'], [60, '1 min'], [300, '5 min'], [1800, '30 min']], S.every, v => { set('every', v); photoTimer(); })), setRow('Titulares', 'Noticias de BBC Mundo sobre el reloj.', sw(S.news, 'Titulares', v => { set('news', v); loadNews(); })),
      h('h3', null, 'Modo noche'), setRow('Cuándo se activa', 'Reloj rojo sobre negro, sin avisos. Las alarmas suenan igual.', chips([['light', 'A oscuras'], ['time', 'Por horario'], ['off', 'Nunca']], S.night, v => { set('night', v); manualNight = null; checkNight(); })),
      S.night === 'time' && setRow('Horario', null, ['from', 'to'].map(k => h('input', { type: 'time', value: S[k], 'aria-label': k === 'from' ? 'Desde' : 'Hasta', style: 'flex:none', onchange: e => { if (e.target.value) { set(k, e.target.value); checkNight(); } } }))),
      h('h3', null, 'Tablet'), setRow('Usar como pantalla de inicio', 'Panel se abre al encender la tablet y al pulsar Inicio. Elige «Panel» en la pantalla que se abre.', sw(st.home, 'Usar como pantalla de inicio', v => { st.home = v; N.useAsHome(v); }))];
  }
};
function cityPicker() {
  const inp = h('input', { type: 'text', placeholder: S.city ? S.city.name : 'Escribe tu ciudad', 'aria-label': 'Ciudad' }), box = h('div', null);
  const go = async () => {
    const q = inp.value.trim(); if (!q) return; fill(box, h('p.dim', null, 'Buscando…'));
    try { const r = JSON.parse(await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=es&format=json`)).results || [];
      fill(box, r.length ? r.map(c => h('button.row', { onclick: () => { S.city = { name: c.name, lat: c.latitude, lon: c.longitude }; wx = null; save(); loadWeather(); renderWeather(); redraw(); } }, h('div.grow', null, h('b', null, c.name), h('span', null, [c.admin1, c.country].filter(Boolean).join(', '))))) : h('p.dim', null, 'No encuentro esa ciudad. Prueba con otra cercana.'));
    } catch { fill(box, h('p.dim', null, 'No se pudo buscar. Comprueba la conexión wifi.')); }
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { inp.blur(); go(); } });
  return h('div', null, h('div.line', null, inp, btn('Buscar', go)), box);
}
const addTimer = (sec, label) => N.alarmSave(JSON.stringify({ kind: 'timer', label: label || '', at: Date.now() + sec * 1000 }));
const addAlarm = (hour, min, days) => N.alarmSave(JSON.stringify({ kind: 'alarm', label: '', hour, min, days: days || [] }));

/* ---------- control panel (swipe down) ---------- */
function setBright(v) { S.bright = Math.max(2, Math.min(100, v)); save(); if (!nightOn) N.brightness(S.bright / 100); }
function setVol(v) { st.volume = Math.max(0, Math.min(100, v)); N.volume(st.volume); }
function control(on) {
  const c = $('#control'); if (!on) { c.hidden = true; return; }
  refreshState();
  const slide = (icon, label, v, fn) => h('label', null, ic(icon), range(label, v, fn));
  fill(c, slide('sun', 'Brillo', S.bright, setBright), slide('vol', 'Volumen', st.volume, setVol), h('div.quick', null,
    h('button.btn' + (S.dnd ? '.on' : ''), { onclick: () => { S.dnd = !S.dnd; save(); control(true); } }, ic('dnd'), S.dnd ? 'No molestar activado' : 'No molestar'), h('button.btn', { onclick: () => { control(false); manualNight = true; checkNight(); } }, ic('moon'), 'Modo noche'),
    h('button.btn', { onclick: () => openSheet('settings') }, ic('gear'), 'Ajustes'), st.battery !== undefined && h('span.btn', { style: 'background:none' }, `Batería ${st.battery} %${st.plugged ? ', cargando' : ''}`)));
  c.hidden = false;
}
addEventListener('pointerdown', e => { idle(); if (!$('#control').hidden && !e.target.closest('#control') && !e.target.closest('#dock')) { control(false); } }, true);
let ty = null;
addEventListener('touchstart', e => { ty = e.touches[0].clientY < innerHeight * .25 && !sheet && $('#ring').hidden && !nightOn ? e.touches[0].clientY : null; }, { passive: true });
addEventListener('touchmove', e => { if (ty !== null && e.touches[0].clientY - ty > 70) { ty = null; control(true); } }, { passive: true });

/* ---------- night mode ---------- */
let nightOn = false, manualNight = null, darkSince = 0, lightSince = 0;
function checkNight() {
  const n = new Date(), cur = pad(n.getHours()) + ':' + pad(n.getMinutes()); let want = false;
  if (S.night === 'time') want = S.from <= S.to ? cur >= S.from && cur < S.to : cur >= S.from || cur < S.to;
  if (S.night === 'light') { if (lux !== null && lux < 3) { darkSince = darkSince || Date.now(); lightSince = 0; } else if (lux !== null && lux > 10) { lightSince = lightSince || Date.now(); darkSince = 0; } want = nightOn ? !(lightSince && Date.now() - lightSince > 4000) : !!darkSince && Date.now() - darkSince > 20000; }
  if (manualNight !== null) { if (want === manualNight && S.night !== 'light') manualNight = null; else want = manualNight; }
  if (sheet || !$('#ring').hidden || voiceBusy) want = nightOn && want;
  if (want === nightOn) return;
  nightOn = want; $('#night').hidden = !want; N.brightness(want ? .01 : S.bright / 100); if (want) control(false); updateBar();
}
$('#night').addEventListener('click', () => { manualNight = false; checkNight(); setTimeout(() => { manualNight = null; darkSince = 0; }, 60000); });

/* ---------- ringing ---------- */
function onRing(list) {
  const r = $('#ring'); if (!list || !list.length) { if (!r.hidden) { r.hidden = true; N.brightness(nightOn ? .01 : S.bright / 100); } return; }
  const a = list[list.length - 1], timer = a.kind === 'timer'; N.brightness(.9);
  fill(r, h('div.big', null, timer ? '0:00' : hm(Date.now())[0]), h('p', null, a.label || (timer ? 'Temporizador terminado' : 'Alarma')), h('div', null, btn('Detener', stopRing, true), btn(timer ? '1 minuto más' : 'Posponer 9 minutos', () => snooze(timer ? 1 : 9)))); r.hidden = false;
}
function stopRing() { N.ringStop(); $('#ring').hidden = true; N.brightness(nightOn ? .01 : S.bright / 100); }
function snooze(m) { N.ringSnooze(m); $('#ring').hidden = true; N.brightness(nightOn ? .01 : S.bright / 100); }

/* ---------- voice ---------- */
let voiceBusy = false, voiceT;
function showVoice(said, answer) { const v = $('#voice'); fill(v, h('div.said', null, said), h('div.answer', { 'aria-live': 'polite' }, answer)); v.hidden = false; }
function endVoice(ms) { clearTimeout(voiceT); voiceT = setTimeout(() => { $('#voice').hidden = true; voiceBusy = false; updateBar(); }, ms); }
function listen() { if (!st.mic) { N.request('mic'); return; } clearTimeout(voiceT); control(false); voiceBusy = true; updateBar(); showVoice('', 'Te escucho'); N.listen(); }
$('#voice').addEventListener('click', () => { N.stopListen(); N.hush(); endVoice(0); });
function onVoice(v) {
  if (v.state === 'ready') showVoice('', 'Te escucho');
  else if (v.state === 'partial' && voiceBusy) showVoice('', v.text);
  else if (v.state === 'final') { const a = v.text ? run(v.text) : 'No te he oído. Toca el micrófono y prueba otra vez.'; if (a) { showVoice(v.text, a); N.speak(a); endVoice(Math.max(5000, a.length * 85)); } else endVoice(0); }
  else if (v.state === 'error') { showVoice('', v.text); endVoice(5000); }
}
const openClaude = () => N.openClaude() || toast('No se ha podido abrir Claude');
const cmd = c => { const ok = N.mediaCmd(c); setTimeout(pollMedia, 400); return ok; };
const joinY = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];

/* Does what was asked and returns the answer to say, or '' when another app takes over. */
function run(text) {
  const c = Commands.parse(text), now = Date.now(), soon = pending();
  switch (c.do) {
    case 'stop': if (!$('#ring').hidden) { stopRing(); return 'Hecho.'; } N.hush(); return cmd('pause') ? 'Hecho.' : 'De acuerdo.';
    case 'snooze': if ($('#ring').hidden) return 'No está sonando ninguna alarma.'; snooze(c.min); return `Vuelvo a avisarte en ${c.min} minutos.`;
    case 'timer': if (!c.sec) return '¿De cuánto tiempo? Di, por ejemplo, «temporizador de 10 minutos».'; addTimer(c.sec, c.label); return `Temporizador de ${lengthText(c.sec)}${c.label ? ', ' + c.label : ''}. Empieza ya.`;
    case 'timerCancel': { const t = soon.filter(a => a.kind === 'timer'); t.forEach(a => N.alarmDelete(a.id)); return !t.length ? 'No hay ningún temporizador.' : t.length === 1 ? 'Temporizador cancelado.' : `He cancelado ${t.length} temporizadores.`; }
    case 'timerLeft': { const t = soon.filter(a => a.kind === 'timer'); return t.length ? t.map(a => `Quedan ${lengthText(Math.ceil((a.at - now) / 1000))}${a.label ? ' para ' + a.label : ''}.`).join(' ') : 'No hay ningún temporizador.'; }
    case 'alarm': if (c.ask) return '¿A qué hora? Di, por ejemplo, «despiértame a las 7 de la mañana».'; addAlarm(c.h, c.min, c.days); return `Alarma a ${spoken(new Date().setHours(c.h, c.min))}, ${repeatText({ days: c.days }).toLowerCase()}.`;
    case 'alarmAt': { const d = new Date(c.at); if (c.at - now < 864e5 && d.getSeconds() === 0) addAlarm(d.getHours(), d.getMinutes()); else N.alarmSave(JSON.stringify({ kind: 'reminder', label: 'Alarma', at: c.at })); return `Alarma puesta para ${dayName(c.at)} a ${spoken(c.at)}.`; }
    case 'alarmList': { const a = soon.filter(x => x.kind === 'alarm'); openSheet('alarms'); return a.length ? 'Tienes alarma ' + joinY(a.map(x => (repeatText(x).toLowerCase() || dayName(x.at)) + ' a ' + spoken(x.at))) + '.' : 'No tienes ninguna alarma activa.'; }
    case 'alarmCancel': { if (!$('#ring').hidden) { stopRing(); return 'Alarma detenida.'; } const a = soon.filter(x => x.kind === 'alarm'); if (a.length === 1) { N.alarmDelete(a[0].id); return `He quitado la alarma de ${spoken(a[0].at)}.`; } if (!a.length) return 'No tienes ninguna alarma activa.'; openSheet('alarms'); return `Tienes ${a.length} alarmas. Toca la que quieras quitar.`; }
    case 'reminder': if (!c.at) return '¿Cuándo te lo recuerdo? Di, por ejemplo, «recuérdame a las 8 de la noche sacar la basura».'; N.alarmSave(JSON.stringify({ kind: 'reminder', label: c.text ? c.text[0].toUpperCase() + c.text.slice(1) : 'Recordatorio', at: c.at })); return `De acuerdo. Te lo recuerdo ${dayName(c.at)} a ${spoken(c.at)}.`;
    case 'listAdd': c.items.forEach(t => S.lists[c.list].push({ text: t[0].toUpperCase() + t.slice(1), done: false })); save(); renderStack(); if (sheet) redraw(); return `He añadido ${joinY(c.items)} a la lista de ${c.list === 'compra' ? 'la compra' : 'tareas'}.`;
    case 'listShow': { listName = c.list; openSheet('lists'); const l = S.lists[c.list].filter(x => !x.done); return l.length ? 'Tienes ' + joinY(l.map(x => x.text)) + '.' : 'La lista está vacía.'; }
    case 'listClear': S.lists[c.list] = []; save(); renderStack(); if (sheet) redraw(); return 'He vaciado la lista.';
    case 'notifRead': { if (!st.notif) { openSheet('setup'); return 'Primero necesito permiso para leer las notificaciones.'; } const n = mine(); openSheet('notifs'); return n.length ? `Tienes ${n.length === 1 ? 'una notificación' : n.length + ' notificaciones'}. ` + n.slice(0, 4).map(x => `${x.app}: ${x.title}. ${x.text.slice(0, 160)}`).join('. ') : 'No tienes notificaciones.'; }
    case 'notifClear': N.notifClear(); return 'He borrado las notificaciones.';
    case 'volume': refreshState(); setVol(c.to !== undefined ? c.to : st.volume + c.by); return `Volumen al ${st.volume} por ciento.`;
    case 'brightness': setBright(c.to !== undefined ? c.to : S.bright + c.by); return `Brillo al ${S.bright} por ciento.`;
    case 'media': return cmd(c.cmd) ? 'Hecho.' : 'No hay música abierta. Di «pon» y el nombre de un artista.';
    case 'mediaWhat': return media ? `Suena ${media.title}${media.artist ? ', de ' + media.artist : ''}.` : 'No suena nada ahora mismo.';
    case 'play': return N.playSearch(c.query) ? '' : 'No encuentro una app de música que admita búsquedas.';
    case 'dnd': S.dnd = c.on; save(); return c.on ? 'No molestar activado.' : 'No molestar desactivado.';
    case 'night': manualNight = c.on; setTimeout(checkNight, 6000); return c.on ? 'Buenas noches.' : 'Modo noche desactivado.';
    case 'time': return `${/^la /.test(spoken(now)) ? 'Es' : 'Son'} ${spoken(now)}.`;
    case 'date': return `Hoy es ${longDate(now)}.`;
    case 'weather': { if (!S.city) { openSheet('settings'); return 'Primero elige tu ciudad en Ajustes.'; } if (!fresh()) return 'Ahora mismo no tengo datos del tiempo.'; openSheet('weather'); const d = wx.daily, i = c.day, r = d.precipitation_probability_max[i]; return `${i === 0 ? `Ahora hay ${Math.round(wx.current.temperature_2m)} grados en ${S.city.name}. Hoy` : i === 1 ? 'Mañana' : 'Pasado mañana'}: ${WMO(d.weather_code[i])[0].toLowerCase()}, mínima de ${Math.round(d.temperature_2m_min[i])} y máxima de ${Math.round(d.temperature_2m_max[i])}. ${r >= 20 ? `Probabilidad de lluvia del ${r} por ciento.` : 'No se espera lluvia.'}`; }
    case 'calendar': { if (!st.cal) { openSheet('calendar'); return 'Primero necesito permiso para ver el calendario.'; } const a = dayStart(c.day), b = dayStart(c.day + 1), e = events.filter(x => { const s = x.allDay ? allDayStart(x) : x.begin, f = x.allDay ? s + (x.end - x.begin) : x.end; return s < b && f > a; }); openSheet('calendar'); const w = c.day ? 'Mañana' : 'Hoy'; return e.length ? `${w} tienes ${joinY(e.map(x => x.title + (x.allDay ? '' : ' a ' + spoken(x.begin))))}.` : `${w} no tienes eventos.`; }
    case 'news': return news.length ? 'Titulares de BBC Mundo. ' + news.slice(0, 4).join('. ') + '.' : 'Ahora mismo no tengo titulares.';
    case 'calc': return c.value === null ? 'No se puede dividir entre cero.' : `Son ${c.value.toLocaleString('es')}.`;
    case 'hello': return 'Hola. ¿En qué te ayudo?';
    case 'help': return 'Puedo poner temporizadores, alarmas y recordatorios, leer tus notificaciones, contarte el tiempo, la agenda y las noticias, llevar tus listas, controlar la música y abrir apps.';
    case 'open': { if (/^(claude|cloud|clod|claud)$/.test(Commands.plain(c.app))) { openClaude(); return ''; } const q = Commands.plain(c.app), l = J(N.apps(), []), a = l.find(x => Commands.plain(x.label) === q) || l.find(x => Commands.plain(x.label).startsWith(q)) || l.find(x => Commands.plain(x.label).includes(q)); if (!a) return `No encuentro la app ${c.app}.`; N.openApp(a.pkg); return ''; }
    case 'search': return N.webSearch(c.query) ? '' : 'Eso todavía no sé hacerlo.';
    default: return 'No te he entendido.';
  }
}

/* ---------- events from Android ---------- */
function refreshState() { st = Object.assign(st, J(N.state(), {})); }
function pollMedia() { const m = J(N.media(), null); if (JSON.stringify(m) !== JSON.stringify(media)) { media = m; renderStack(); } }
function loadEvents() { events = J(N.calendar(7), []); }
window.onNative = (type, d) => {
  switch (type) {
    case 'notif': onNotif(d); break;
    case 'notifs': notifs = d; refreshState(); renderStack(); updateBar(); break;
    case 'notifGone': notifs = notifs.filter(n => n.key !== d.key); renderStack(); updateBar(); if (sheet && sheet.name === 'notifs' && !typing()) redraw(); break;
    case 'alarms': alarms = d; renderStack(); if (sheet && sheet.name === 'alarms') redraw(); break;
    case 'ring': onRing(d); break;
    case 'voice': onVoice(d); break;
    case 'http': { const w = waiting[d.id]; if (w) { delete waiting[d.id]; d.error !== undefined ? w[1](new Error(d.error)) : w[0](d.body); } break; }
    case 'lux': lux = d; checkNight(); break;
    case 'sound': refreshState(); if (d) toast('Sonido guardado'); else toast('No se puede usar ese sonido. Prueba con «Usar un archivo».'); if (sheet) redraw(); break;
    case 'photos': refreshState(); paint(); nextPhoto(); if (sheet) redraw(); break;
    case 'resume': testing = null; refreshState(); notifs = J(N.notifications(), []); loadEvents(); pollMedia(); onRing(st.ringing); lastMin = ''; tick(); updateBar(); if (sheet && !typing()) redraw(); break;
    case 'home': closeSheet(); control(false); break;
    case 'back': if (!$('#voice').hidden) $('#voice').click(); else if (!$('#control').hidden) control(false); else if (sheet) closeSheet(); break;
  }
};

$('#weather').addEventListener('click', () => openSheet(S.city ? 'weather' : 'setup'));
loadEvents(); renderWeather(); tick(); headline(); nextPhoto(); photoTimer(); updateBar(); N.brightness(S.bright / 100);
loadWeather(); loadNews(); onRing(st.ringing); pollMedia();
setInterval(tick, 1000); setInterval(pollMedia, 3000); setInterval(checkNight, 5000); setInterval(headline, 15000);
setInterval(loadWeather, 20 * 60000); setInterval(loadNews, 30 * 60000); setInterval(() => { loadEvents(); renderStack(); }, 5 * 60000);
if (!S.setup) openSheet('setup');
