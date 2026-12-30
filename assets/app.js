'use strict';
const N = window.Native, $ = s => document.querySelector(s);
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

/* ---------- settings ---------- */
const DEFAULTS = { city: null, unit: 'c', h24: null, chime: true, read: false, hide: false, muted: [], news: true, every: 60,
  night: 'light', from: '22:30', to: '07:00', bright: 80, turn: 20, daily: true, note: '', widgets: ['weather', 'notifs', 'calendar', 'music', 'alarms', 'compra', 'photos', 'note', 'news', 'video', 'tareas'], dnd: false, face: 'photo', tint: '#ffffff', sunrise: true, musicPage: true, lists: { compra: [], tareas: [] }, setup: false };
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
  music: '<path d="M9 18V6l11-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>', queue: '<path d="M4 7h9M4 12h9M4 17h5M18 17V6l3 1.500"/><circle cx="15.800" cy="17" r="2.200"/>', open: '<path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', alarm: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M4 5l3-2.5M20 5l-3-2.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', apps: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  menu: '<path d="M4 7h16M4 12h12M4 17h8"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>', bulb: '<path d="M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0v3h-7z"/>', grid: '<rect x="4" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="6" height="7" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/>',
  note: '<path d="M5 4h14v10l-5 6H5zM14 20v-6h5"/>', keys: '<rect x="3" y="6" width="18" height="12" rx="2.500"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', hist: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4l3 2"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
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

/* Clock faces for the full-screen clock */
const FACES = { photo: 'Con foto', digital: 'Digital', stack: 'Grande', analog: 'Analógico' }, TINTS = [['#ffffff', 'Blanco'], ['#7fd4ff', 'Azul'], ['#ffc76b', 'Ámbar'], ['#8ee6b4', 'Verde'], ['#ff9db0', 'Rosa'], ['#c9b6ff', 'Violeta']];
function face(kind) {
  const e = h('div.face.f-' + kind, { style: '--tint:' + S.tint });
  if (kind === 'analog') {
    const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true"><g class="ticks">${[...Array(60).keys()].map(i => i % 15 ? `<path d="M100 ${i % 5 ? 9 : 7}v${i % 5 ? 3 : 8}" transform="rotate(${i * 6} 100 100)" stroke-width="${i % 5 ? 1 : 2.400}"/>` : '').join('')}</g><g class="nums"><text x="100" y="43">12</text><text x="171" y="111">3</text><text x="100" y="180">6</text><text x="29" y="111">9</text></g><path class="hh" d="M100 100V54"/><path class="mm" d="M100 100V26"/><path class="ss" d="M100 114V20"/><circle cx="100" cy="100" r="4"/></svg>`;
    e.append(t.content.firstChild);
  } else e.append(h('div.ft', null, h('span.fh'), h('i', null, ':'), h('span.fm'), h('small.fa')));
  e.append(h('div.fd')); drawFace(e); return e;
}
function drawFace(e) {
  const n = new Date(), put = (c, t) => { const x = e.querySelector(c); if (x && x.textContent !== t) x.textContent = t; }, turnTo = (c, a) => { const x = e.querySelector(c); if (x) x.setAttribute('transform', `rotate(${a} 100 100)`); }, [t, ap] = hm(n), [H, m] = t.split(':');
  put('.fh', H); put('.fm', m); put('.fa', ap); put('.fd', longDate(n));
  turnTo('.hh', n.getHours() % 12 * 30 + n.getMinutes() / 2); turnTo('.mm', n.getMinutes() * 6); turnTo('.ss', n.getSeconds() * 6);
}

let lastMin = '';
function tick() {
  const now = new Date(), [t, ap] = hm(now), key = t + ap + now.getDate();
  if (key !== lastMin) {
    lastMin = key;
    for (const id of ['#nclock', '#bigclock']) if ($(id)) fill($(id), t, ap && h('small', null, ap));
    $('#clock').textContent = t; if ($('#bigdate')) $('#bigdate').textContent = longDate(now);
    renderStack(); checkNight();
    if (sheet && ['alarms', 'weather'].includes(sheet.name) && !document.activeElement.matches('input')) redraw();
  }
  document.querySelectorAll('.face').forEach(drawFace); progress();
  document.querySelectorAll('[data-until]').forEach(e => { e.textContent = left(e.dataset.until - Date.now()); });
}

/* ---------- full-screen pictures: own photos, or Wikimedia's photo of the day ---------- */
let daily = [], photoI = -1;
const web = u => 'web/' + encodeURIComponent(u);
async function loadDaily() {
  if (!S.daily || st.photos) return;
  const got = [];
  await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(async n => {
    const d = new Date(dayStart(-n));
    try {
      const i = JSON.parse(await get(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`)).image, src = i.image.source.split('?')[0], m = src.match(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(.\/..)\/([^/]+\.jpe?g)$/i);
      if (!m || i.image.width < 1921 || i.image.width / i.image.height < 1.2) return; // upright pictures don't fill the screen
      const t = i.thumbnail && i.thumbnail.source;
      got.push({ n, alt: /^https:\/\/(thumb|upload)\.wikimedia\.org\//.test(t || '') ? web(t) : '', src: web(`https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${m[2]}/1920px-${m[2]}`), by: [i.artist && (i.artist.name || i.artist.text), i.license && i.license.type, 'Wikimedia Commons'].filter(Boolean).join(', ') });
    } catch (e) { console.warn('daily', e.message); }
  }));
  daily = got.sort((a, b) => a.n - b.n); if (daily.length) nextPhoto(1);
}
const pictures = () => st.photos ? Array.from({ length: st.photos }, (_, i) => ({ src: 'photo/' + i, by: '' })) : S.daily ? daily : [];
function show(scene, src, then, bad) { // swap only once the picture has loaded
  const im = new Image(); im.onload = () => { if (!scene) { then(); return; } const p = scene.querySelectorAll('.photo'), on = p[0].classList.contains('on') ? 1 : 0; p[on].style.backgroundImage = `url("${src}")`; p[on].classList.add('on'); p[1 - on].classList.remove('on'); then(); }; im.onerror = bad || then; im.src = src;
}
function nextPhoto(step = 1) {
  const l = pictures(), sc = $('#s-clock.withphoto');
  if (sc) sc.querySelector('.arrows').hidden = l.length < 2;
  if (!l.length) { if (sc) { sc.querySelectorAll('.photo').forEach(p => p.classList.remove('on')); $('#credit').textContent = ''; } renderStack(); return; }
  photoI = photoI < 0 ? Math.floor(Math.random() * l.length) : (photoI + step + l.length) % l.length;
  const p = l[photoI], ok = () => { if ($('#credit')) $('#credit').textContent = p.by; renderStack(); };
  show(sc, p.src, ok, () => { if (p.alt) { p.src = p.alt; p.alt = ''; show(sc, p.src, ok, () => { daily = daily.filter(x => x !== p); renderStack(); }); } else { daily = daily.filter(x => x !== p); renderStack(); } });
}
let newsI = -1;
function nextNews(step = 1) {
  const sc = $('#s-news'); if (!sc || !news.length) return;
  newsI = (newsI + step + news.length) % news.length; const n = news[newsI], put = () => { $('#newstitle').textContent = n.title; };
  if (n.img) show(sc, n.img, put); else put();
}

/* ---------- internet: weather (Open-Meteo) and headlines (BBC Mundo) ---------- */
const waiting = {}; let seq = 0;
const get = url => new Promise((ok, no) => { const id = 'r' + ++seq; waiting[id] = [ok, no]; N.http(id, url); setTimeout(() => { if (waiting[id]) { delete waiting[id]; no(new Error('timeout')); } }, 30000); });
const WMO = c => c === 0 ? ['Despejado', 'sun'] : c <= 2 ? ['Algo nublado', 'part'] : c === 3 ? ['Nublado', 'cloud'] : c <= 48 ? ['Niebla', 'fog'] : c <= 57 ? ['Llovizna', 'rain'] :
  c <= 67 ? ['Lluvia', 'rain'] : c <= 77 ? ['Nieve', 'snow'] : c <= 82 ? ['Chubascos', 'rain'] : c <= 86 ? ['Nieve', 'snow'] : ['Tormenta', 'storm'];
const CLOUD = (y, f) => `<path d="M8.500 ${y}a4.500 4.500 0 0 1-.4-9 6.200 6.200 0 0 1 11.900 1.300A3.900 3.900 0 0 1 19.500 ${y}z" fill="${f}"/>`, RAYS = (x, y, k) => [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M${x} ${y - 6.500 * k}v${-2.600 * k}" transform="rotate(${a} ${x} ${y})" stroke="#ffd23f" stroke-width="${1.700 * k}" stroke-linecap="round"/>`).join('');
const DROPS = (n, c) => [8, 13, 18].slice(0, n).map(x => `<path d="M${x} 19.500l-1.200 3" stroke="${c}" stroke-width="1.700" stroke-linecap="round"/>`).join('');
const WX = { sun: `<circle cx="12" cy="12" r="4.800" fill="#ffd23f"/>${RAYS(12, 12, 1.050)}`, moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" fill="#e8edff"/>', part: `<circle cx="9" cy="8.500" r="3.600" fill="#ffd23f"/>${RAYS(9, 8.500, .800)}${CLOUD(20.500, '#fff')}`, night: `<path d="M15 9A6 6 0 0 1 8 2.500 6 6 0 1 0 15 9z" fill="#e8edff"/>${CLOUD(20.500, '#fff')}`,
  cloud: CLOUD(18, '#fff'), rain: CLOUD(16.500, '#fff') + DROPS(3, '#7fd0ff'), storm: CLOUD(16, '#e4e9f2') + '<path d="M14 14.500l-3.500 5h3l-1.500 4 4.500-5.500h-3z" fill="#ffd23f"/>', snow: CLOUD(16, '#fff') + '<path d="M8 20h.01M13 22h.01M18 20h.01" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>', fog: CLOUD(14.500, '#fff') + '<path d="M5 18h15M8 21.500h10" stroke="#dfe6f2" stroke-width="1.800" stroke-linecap="round"/>' };
const wIcon = (c, day = true) => { const n = WMO(c)[1], t = document.createElement('template'); t.innerHTML = `<svg class="wi" viewBox="0 0 24 24" aria-hidden="true">${WX[day ? n : { sun: 'moon', part: 'night' }[n] || n]}</svg>`; return t.content.firstChild; };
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
  if (!S.news) { news = []; buildPages(); return; }
  try {
    const x = new DOMParser().parseFromString(await get('https://feeds.bbci.co.uk/mundo/rss.xml'), 'text/xml');
    news = [...x.querySelectorAll('item')].slice(0, 15).map(i => { const q = t => (i.getElementsByTagName(t)[0] || { textContent: '' }).textContent.trim(), m = i.getElementsByTagName('media:thumbnail')[0], u = m && m.getAttribute('url');
      return { title: q('title'), text: q('description'), url: q('link'), img: u && u.startsWith('https://ichef.bbci.co.uk/') ? web(u.replace(/\/\d+\/cpsprodpb/, '/1536/cpsprodpb')) : '' }; }).filter(n => n.title);
    buildPages();
  } catch (e) { console.warn('news', e.message); }
}
const fresh = () => wx && Date.now() - wx.got < 6 * 36e5;
function renderWeather() {
  fill($('#weather'), !S.city ? 'Elige tu ciudad' : fresh() ? [wIcon(wx.current.weather_code, wx.current.is_day), deg(wx.current.temperature_2m)] : S.city.name);
  renderStack();
}

/* ---------- home ---------- */
const mine = () => notifs.filter(n => !S.muted.includes(n.pkg)).sort((a, b) => b.time - a.time);
const pending = () => alarms.filter(a => a.enabled !== false).sort((a, b) => a.at - b.at);
const pic = n => img(n.large ? 'large/' + encodeURIComponent(n.key) : 'icon/' + encodeURIComponent(n.pkg), '.pic');
function repeatText(a) { const d = a.days || []; if (!d.length) return ''; const s = [...d].sort().join('');
  return s === '0123456' ? 'Todos los días' : s === '12345' ? 'De lunes a viernes' : s === '06' ? 'Fines de semana' : [...d].sort((x, y) => (x + 6) % 7 - (y + 6) % 7).map(i => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][i]).join(', '); }

/* Widgets. Each returns its contents; the frame around it never changes, so the page doesn't jump. */
const head = (t, sheetName) => h('h2', { onclick: sheetName && (() => openSheet(sheetName)) }, t);
const none = t => h('p.none', null, t);
const WIDGETS = {
  weather: ['El tiempo', () => {
    if (!S.city) return [head('El tiempo'), none('Elige tu ciudad para ver el tiempo.'), btn('Elegir ciudad', () => openSheet('setup'))];
    if (!fresh()) return [head(S.city.name), none('Sin datos. Se actualizará cuando haya conexión.')];
    const c = wx.current, d = wx.daily, H = wx.hourly, i = Math.max(0, H.time.findIndex(t => t * 1000 > Date.now()));
    return [head(S.city.name, 'weather'), h('div.now', { onclick: () => openSheet('weather') }, wIcon(c.weather_code, c.is_day), h('b', null, deg(c.temperature_2m))), h('p.cond', null, WMO(c.weather_code)[0], h('br'), `Máx ${deg(d.temperature_2m_max[0])}  Mín ${deg(d.temperature_2m_min[0])}`),
      h('div.three', null, [0, 1, 2].map(k => h('div', null, is24() ? pad(new Date(H.time[i + k] * 1000).getHours()) + ':00' : hm(H.time[i + k] * 1000).join(' ').replace(':00', ''), wIcon(H.weather_code[i + k], H.is_day[i + k]), deg(H.temperature_2m[i + k]))))];
  }],
  notifs: ['Notificaciones', () => {
    const ns = mine(); if (!st.notif) return [head('Notificaciones'), none('Falta tu permiso para mostrar las notificaciones.'), btn('Dar permiso', () => openSheet('setup'))];
    return [head('Notificaciones', 'notifs'), ns.length ? h('div.scroll', null, ns.slice(0, 12).map(n => h('button.nt', { onclick: () => openSheet('notifs') }, pic(n), h('div.grow', null, h('span', null, `${n.app}, ${ago(n.time)}`), h('b', null, S.hide ? 'Nueva notificación' : n.title || n.app), !S.hide && h('p', null, n.text))))) : none('No tienes notificaciones.')];
  }],
  calendar: ['Agenda', () => {
    const ev = events.filter(e => (e.allDay ? allDayStart(e) + (e.end - e.begin) : e.end) > Date.now()).slice(0, 10); let last = '';
    if (!st.cal) return [head('Agenda'), none('Falta tu permiso para ver el calendario.'), btn('Dar permiso', () => N.request('cal'))];
    return ev.length ? [h('div.scroll.agenda', { onclick: () => openSheet('calendar') }, ev.map(e => { const d = dayName(Math.max(dayStart(), e.allDay ? allDayStart(e) : e.begin)), t = d !== last && h('h2', null, d[0].toUpperCase() + d.slice(1)); last = d; return [t, h('div.ev', { style: '--c:' + e.color }, h('span', null, e.allDay ? 'Todo el día' : `${clockText(e.begin)} - ${clockText(e.end)}`), h('b', null, e.title))]; }))] : [head('Hoy', 'calendar'), none('No hay eventos en los próximos 7 días.')];
  }],
  music: ['Música', () => media ? [head(media.app, 'music'), h('div.cover', { onclick: () => goTo('music') }, img(artSrc())), h('div.one.grow0', { onclick: () => goTo('music') }, h('b', null, media.title), h('span', null, media.artist)), h('div.ctl', null, iconBtn('prev', 'Anterior', () => cmd('prev')), h('button.icon.main', { 'aria-label': media.playing ? 'Pausar' : 'Reproducir', onclick: () => cmd('toggle') }, ic(media.playing ? 'pause' : 'play')), iconBtn('next', 'Siguiente', () => cmd('next')))]
    : recent.length ? [head('Escuchado hace poco', 'music'), h('div.cover', { onclick: () => playSong(recent[0]) }, recent[0].art ? img(recent[0].art) : ic('music')), h('div.one.grow0', { onclick: () => playSong(recent[0]) }, h('b', null, recent[0].title), h('span', null, recent[0].artist)), h('div.ctl', null, iconBtn('play', 'Reproducir ' + recent[0].title, () => playSong(recent[0])))]
    : [head('Música', 'music'), none('Di «pon música de» y un artista, o abre tu app de música.'), appRow(MUSICA)]],
  alarms: ['Alarmas y temporizadores', () => {
    const l = pending(), t = l.filter(a => a.kind === 'timer'), o = l.filter(a => a.kind !== 'timer').slice(0, 5);
    return [head('Alarmas y temporizadores', 'alarms'), h('div.scroll', null, t.map(a => h('div.tm', null, h('div.grow', null, h('div.big', { 'data-until': a.at }, left(a.at - Date.now())), a.label && h('span', null, a.label)), iconBtn('x', 'Cancelar temporizador', () => N.alarmDelete(a.id)))), o.map(a => h('div.tm', { onclick: () => openSheet('alarms') }, h('div.grow', null, h('b', null, `${dayName(a.at)}, ${clockText(a.at)}`), h('span', null, a.label || repeatText(a) || 'Alarma')))), !l.length && none('No hay nada programado.')), h('div.mini', null, [5, 10, 30].map(m => h('button', { onclick: () => addTimer(m * 60) }, m + ' min')))];
  }],
  compra: ['Lista de la compra', () => listWidget('compra', 'Lista de la compra')], tareas: ['Tareas', () => listWidget('tareas', 'Tareas')],
  photos: ['Fotos', () => { const l = pictures(), p = l[Math.max(0, photoI)]; return p ? [h('div.fill', { style: `background-image:url("${p.src}")`, onclick: () => goTo('clock') }), h('div.cap', null, h('b', null, st.photos ? 'Tus fotos' : 'Foto del día'), p.by && h('span', null, p.by))] : [head('Fotos'), none('Elige tus fotos para verlas aquí y a pantalla completa.'), btn('Elegir fotos', () => N.pickPhotos())]; }],
  note: ['Nota adhesiva', () => [h('div.paper', { onclick: () => openSheet('note') }, S.note || 'Toca para escribir una nota.')]],
  news: ['Noticias', () => [head('BBC Mundo'), news.length ? h('div.scroll', null, news.slice(0, 6).map((n, i) => h('button.nw', { onclick: () => { newsI = i - 1; nextNews(); goTo('news'); } }, n.img && img(n.img), h('b', null, n.title)))) : none('Ahora mismo no hay titulares.')]],
  video: ['Vídeo', () => [head('Vídeo', 'video'), appRow(VIDEO)]], hogar: ['Casa inteligente', () => [head('Casa inteligente', 'hogar'), appRow(HOGAR)]]
};
const MUSICA = /spotify|music|deezer|tidal|soundcloud|radio|podcast|audible/i;
const VIDEO = /youtube|netflix|prime ?video|disney|hbo|^max$|twitch|vlc|plex|crunchyroll|pluto|paramount|apple tv|vix|tubi|mx player/i, HOGAR = /alexa|google home|smartthings|smart ?life|tuya|hue|mi home|xiaomi home|tapo|kasa|ezviz|ring|home assistant|sonoff|ewelink/i;
let appList = null;
const apps = () => appList || (appList = J(N.apps(), []));
function appRow(re) { const l = apps().filter(a => re.test(a.label)).slice(0, 6); return l.length ? h('div.appgrid', null, l.map(a => h('button', { onclick: () => N.openApp(a.pkg) || toast('No se ha podido abrir') }, img('icon/' + encodeURIComponent(a.pkg)), h('span', null, a.label)))) : none('No hay apps de este tipo en la tablet.'); }
function listWidget(k, t) { const l = S.lists[k].filter(x => !x.done); return [h('h2', { onclick: () => { listName = k; openSheet('lists'); } }, t), l.length ? h('div.scroll', null, l.slice(0, 12).map(x => h('button.li', { onclick: () => { x.done = true; save(); renderStack(); } }, h('span.check'), h('b', null, x.text)))) : none('La lista está vacía.')]; }

/* ---------- music: whatever app is playing, Spotify included ---------- */
let recent = J(localStorage.recent, []), artV = 0, wanted = 0, musicKey = '', dragging = false;
const artSrc = () => media.art ? `art/${encodeURIComponent(media.title)}?${artV}` : 'icon/' + encodeURIComponent(media.pkg);
const mmss = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
const nowAt = () => Math.min(media.dur || Infinity, media.pos + (media.playing ? (Date.now() - media.at) * media.speed : 0));
function progress() {
  const t = $('#mtime'), b = $('#mbar'); if (!t || !b || !media || dragging) return;
  t.textContent = `${mmss(nowAt())} / ${mmss(media.dur)}`; b.value = nowAt(); b.style.setProperty('--v', nowAt() / media.dur * 100 + '%');
}
// The cover colours the page, and a small copy of it is kept for "played recently"
function onArt(e) {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), im = e.target; c.width = c.height = 12; x.drawImage(im, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data; let R = 0, G = 0, B = 0, w = 0;
  for (let i = 0; i < d.length; i += 4) { const M = Math.max(d[i], d[i + 1], d[i + 2]), m = Math.min(d[i], d[i + 1], d[i + 2]), k = (M - m) * (M - m) / 255 + 1; R += d[i] * k; G += d[i + 1] * k; B += d[i + 2] * k; w += k; }
  R /= w; G /= w; B /= w; const M = Math.max(R, G, B), m = Math.min(R, G, B), D = M - m, H = !D ? 210 : M === R ? ((G - B) / D * 60 + 360) % 360 : M === G ? (B - R) / D * 60 + 120 : (R - G) / D * 60 + 240, L = (M + m) / 510, sat = D ? D / 255 / (1 - Math.abs(2 * L - 1)) : 0;
  const p = $('#s-music'); if (p) { p.style.setProperty('--mh', Math.round(H)); p.style.setProperty('--ms', Math.round(Math.min(.6, sat) * 100) + '%'); }
  if (!media || !media.art) return; c.width = c.height = 240; const k = Math.min(im.naturalWidth, im.naturalHeight); x.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, 240, 240); remember(c.toDataURL('image/jpeg', .72));
}
function remember(art) {
  if (!media || !media.playing) return; const { title, artist, app } = media, old = recent.find(r => r.title === title && r.artist === artist);
  recent = [{ title, artist, app, art: art || (old && old.art) || '' }, ...recent.filter(r => r !== old)].slice(0, 13);
  try { localStorage.recent = JSON.stringify(recent); } catch { recent.length = 6; }
}
// Asks the app that is open; if that changes nothing, hands the search to Android, which opens the music app
function playSong(q) {
  if (typeof q !== 'string') q = [q.title, q.artist].filter(Boolean).join(' '); wanted = Date.now();
  if (media && N.mediaFind(q)) { const t = media.title; setTimeout(() => { if (!media || media.title === t) N.playSearch(q); }, 6000); if (sheet) closeSheet(); goTo('music'); return 'here'; }
  if (N.playSearch(q)) return 'out'; toast('No encuentro una app de música que admita búsquedas.'); return '';
}
const songs = (l, cls) => h('div.songs' + (cls || ''), null, l.map(x => h('button.song', { 'aria-label': `Reproducir ${x.title}`, onclick: () => playSong(x) }, x.art ? img(x.art) : h('div.noart', null, ic('music')), h('b', null, x.title), h('span', null, x.artist))));
function renderMusic(force) {
  const e = $('#s-music'); if (!e || !media) return;
  const m = media, others = recent.filter(x => x.title !== m.title || x.artist !== m.artist), key = JSON.stringify([m.title, m.artist, m.album, m.playing, m.art, m.actions, m.queue.length, m.dur, artV, others.map(x => x.title)]);
  if (key === musicKey && !force && e.firstChild) return; musicKey = key; const old = e.querySelector('.mscroll'), y = old ? old.scrollTop : 0;
  const seek = v => { dragging = false; media.pos = +v; media.at = Date.now(); N.mediaSeek(+v); setTimeout(pollMedia, 500); };
  const extra = m.actions.map((a, i) => h('button.icon', { 'aria-label': a.name, title: a.name, onclick: () => { N.mediaAction(a.id); setTimeout(pollMedia, 500); } }, a.icon ? h('img', { src: `act/${a.icon}`, alt: '', onerror: ev => ev.target.replaceWith(a.name.slice(0, 3)) }) : a.name.slice(0, 3))), half = Math.ceil(extra.length / 2);
  fill(e, h('div.mscroll', null, h('div.mtop', null, h('button.pill', { onclick: () => openSheet('music') }, 'Música y más'), iconBtn('mic', 'Hablar', listen)),
    h('div.mnow', null, h('img.mart', { src: artSrc(), alt: '', onload: onArt }), h('div.mtxt', null, h('small', null, m.app), h('h1', null, m.title), h('p', null, m.artist), m.album && h('p', null, m.album))),
    m.dur > 0 ? h('div.mprog', null, h('div', { id: 'mtime' }), h('input', { id: 'mbar', type: 'range', min: 0, max: m.dur, value: nowAt(), disabled: !m.seek, 'aria-label': 'Posición de la canción', oninput: ev => { dragging = true; ev.target.style.setProperty('--v', ev.target.value / m.dur * 100 + '%'); $('#mtime').textContent = `${mmss(ev.target.value)} / ${mmss(m.dur)}`; }, onchange: ev => seek(ev.target.value) })) : h('div.mprog'),
    h('div.mctl', null, h('div', null, m.queue.length > 0 && iconBtn('queue', 'A continuación', () => openSheet('queue')), iconBtn('open', 'Abrir ' + m.app, () => N.openApp(m.pkg))),
      h('div', null, extra.slice(0, half), iconBtn('prev', 'Anterior', () => cmd('prev')), h('button.icon.main', { 'aria-label': m.playing ? 'Pausar' : 'Reproducir', onclick: () => cmd('toggle') }, ic(m.playing ? 'pause' : 'play')), iconBtn('next', 'Siguiente', () => cmd('next')), extra.slice(half)),
      h('div', null, iconBtn('vol', 'Volumen', () => { const v = $('#mvol'); v.hidden = !v.hidden; }))),
    h('label', { id: 'mvol', hidden: true }, ic('vol'), range('Volumen', st.volume, setVol)),
    others.length > 0 && [h('h2', null, 'Escuchado hace poco'), songs(others)]));
  e.querySelector('.mscroll').scrollTop = y; progress(); if (!m.art) remember();
}

/* What the left side of the first page suggests. Tapping it does what it says. */
const GLYPHS = { face: '<path d="M10 22v-8q0-4 4-4h8M42 10h8q4 0 4 4v8M10 42v8q0 4 4 4h8M24 27q2-4 5 0M36 27q2-4 5 0M22 38q10 11 21 0"/><path d="M43 38q9 3 7 11t-9 4 12 1"/>', bell: '<path d="M18 44V30q0-14 14-14t14 14v14l5 5H13zM27 54q5 5 10 0M32 16v-5"/>', sun: '<circle cx="32" cy="32" r="11"/><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M15 49l4-4M45 19l4-4"/>', note: '<path d="M26 46V16l22-5v29"/><circle cx="20" cy="46" r="6"/><circle cx="42" cy="40" r="6"/>', page: '<path d="M14 12h30v40H18q-4 0-4-4zM44 22h7v26q0 4-4 4M21 21h16M21 30h16M21 39h10"/>', clock: '<circle cx="32" cy="34" r="19"/><path d="M32 23v11l8 5M13 17l7-6M51 17l-7-6"/>' };
let tip = 0;
function suggestions() {
  const H = new Date().getHours(), hi = H < 6 ? 'Buenas noches' : H < 12 ? 'Buenos días' : H < 20 ? 'Buenas tardes' : 'Buenas noches', n = mine().length, out = [];
  if (n) out.push([`${hi}. Tienes ${n === 1 ? 'una notificación' : n + ' notificaciones'}. ¿Te ${n === 1 ? 'la' : 'las'} leo?`, 'bell', 'lee mis notificaciones']);
  out.push([`${hi}. ¿En qué te ayudo?`, 'face', null]);
  if (fresh()) out.push([`¿Quieres saber qué tiempo hará ${H < 15 ? 'hoy' : 'mañana'}?`, 'sun', `qué tiempo hace ${H < 15 ? 'hoy' : 'mañana'}`]);
  if (news.length) out.push(['¿Te cuento las noticias?', 'page', 'noticias']);
  if (H >= 20) out.push(['¿Te despierto mañana a las 7?', 'clock', 'despiértame a las 7']); else out.push(['¿Ponemos un temporizador de 10 minutos?', 'clock', 'temporizador de 10 minutos']);
  if (media) out.push([`¿Seguimos con ${media.title}?`, 'note', 'reproduce la musica']);
  return out;
}
function renderHello() {
  const l = suggestions(), i = tip % l.length, [t, g, c] = l[i], e = $('#hello'); if (!e || e.dataset.t === t + i + l.length) return;
  e.dataset.t = t + i + l.length; const box = document.createElement('template'); box.innerHTML = `<svg class="glyph" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fe0ff"/><stop offset="1" stop-color="#3f8cff"/></linearGradient></defs><g fill="none" stroke="url(#gg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[g]}</g></svg>`;
  fill(e, h('button.say', { onclick: () => c ? ask(c) : listen() }, t), box.content.firstChild, h('div.rail', { style: `--n:${l.length};--i:${i}` }));
}

/* Pages: "for you", the rest of the widgets in threes, the clock over a photo, and the news */
let shape = '', W = {};
function buildPages() {
  const list = S.widgets.filter(w => WIDGETS[w]), key = [list.join(), !!news.length, !!media, S.face, S.tint].join('|'); if (key === shape) { renderStack(); return; }
  shape = key; W = {};
  const card = n => (W[n] = h('section.w.w-' + n, null)), arrows = f => h('div.arrows', null, iconBtn('left', 'Anterior', () => f(-1)), iconBtn('right', 'Siguiente', () => f(1)));
  const pages = [h('div.page.foryou', null, h('div', { id: 'hello' }), list.slice(0, 2).map(card))];
  for (let i = 2; i < list.length; i += 3) pages.push(h('div.page.trio', null, list.slice(i, i + 3).map(card)));
  if (media) pages.push(h('div.page.music', { id: 's-music' }));
  const faces = () => openSheet('clock');
  if (S.face !== 'photo') pages.push(h('div.page.scene', { id: 's-clock', onclick: faces }, face(S.face)));
  else pages.push(h('div.page.scene.withphoto', { id: 's-clock' }, h('div.photo'), h('div.photo'), h('div.shade'), h('div.low', null, h('div', { id: 'bigclock', style: 'color:' + S.tint, onclick: faces }), h('div', { id: 'bigdate' }), h('small', { id: 'credit' }), arrows(nextPhoto))));
  if (news.length) pages.push(h('div.page.scene', { id: 's-news' }, h('div.photo'), h('div.photo'), h('div.shade'), h('div.low', null, h('span', null, 'Noticias'), h('button', { id: 'newstitle', onclick: () => news[newsI] && N.openUrl(news[newsI].url) }), h('small', null, 'BBC Mundo'), arrows(nextNews))));
  const y = $('#pager').scrollLeft; fill($('#pager'), pages); $('#pager').scrollLeft = y;
  fill($('#dots'), pages.map(() => h('i'))); newsI = -1; photoI = -1; lastMin = ''; tick(); nextPhoto(); nextNews(); renderMusic(true); onPage();
}
const pageNow = () => Math.round($('#pager').scrollLeft / innerWidth);
function onPage() { const i = pageNow(); [...$('#dots').children].forEach((d, k) => { d.className = k === i ? 'on' : ''; }); const p = $('#pager').children[i]; document.body.classList.toggle('atclock', !!p && p.id === 's-clock'); document.body.classList.toggle('atmusic', !!p && p.id === 's-music'); }
$('#pager').addEventListener('scroll', onPage, { passive: true });
function jump(i) { const p = $('#pager'); if (i === pageNow()) return; p.style.opacity = 0; setTimeout(() => { p.scrollTo({ left: i * innerWidth, behavior: 'instant' }); onPage(); p.style.opacity = 1; }, 350); }
const goTo = id => { const i = [...$('#pager').children].findIndex(p => p.id === 's-' + id); if (i >= 0) jump(i); touched = Date.now(); };
// Left alone, it moves between the first page, the clock and the news
let touched = Date.now(), turned = Date.now();
function turn() {
  if (!S.turn || sheet || nightOn || !$('#voice').hidden || !$('#ring').hidden || !$('#banner').hidden || Date.now() - touched < 45000 || Date.now() - turned < S.turn * 1000) return;
  if (media && media.playing && S.musicPage) { if (!document.body.classList.contains('atmusic')) { turned = Date.now(); jump([...$('#pager').children].findIndex(p => p.id === 's-music')); } return; } // stays while music plays, like an Echo Show
  turned = Date.now(); tip++; const c = [...$('#pager').children], stops = [0, ...c.map((p, i) => p.id && p.id !== 's-music' ? i : 0).filter(Boolean)], now = pageNow(), next = stops[(stops.indexOf(now) + 1) % stops.length] || 0;
  if (c[next].id === 's-clock') nextPhoto(); if (c[next].id === 's-news') nextNews(); renderHello(); jump(next);
}

function renderStack() {
  const ns = mine(), soon = pending();
  for (const n in W) { const o = W[n].querySelector('.scroll'), y = o ? o.scrollTop : 0; fill(W[n], WIDGETS[n][1]()); const c = W[n].querySelector('.scroll'); if (c) c.scrollTop = y; }
  if (W.weather) W.weather.classList.toggle('dark', !!wx && !wx.current.is_day);
  renderHello();
  fill($('#top'), iconBtn('menu', 'Menú', () => openSheet('menu')), h('button.icon.bell' + (ns.length ? '.new' : ''), { 'aria-label': ns.length ? ns.length + ' notificaciones' : 'Notificaciones', onclick: () => openSheet('notifs') }, ic('bell')), h('button.icon.mic', { 'aria-label': 'Hablar', onclick: listen }, ic('mic')), h('button.claude', { onclick: openClaude }, ic('chat'), 'Claude'));
  $('#ninfo').textContent = [soon.find(a => a.kind === 'alarm') && 'Alarma a ' + spoken(soon.find(a => a.kind === 'alarm').at), ns.length && (ns.length === 1 ? '1 notificación' : ns.length + ' notificaciones')].filter(Boolean).join('  ·  ');
}
const eventTime = e => e.allDay ? `${dayName(allDayStart(e))}, todo el día` : `${dayName(e.begin)}, ${clockText(e.begin)}`;
// All-day events are stored at midnight UTC
const allDayStart = e => { const d = new Date(e.begin); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); };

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
const typing = () => document.activeElement && document.activeElement.matches('input[type=text],textarea');

/* ---------- sheets ---------- */
const TITLES = { notifs: 'Notificaciones', alarms: 'Alarmas y temporizadores', lists: 'Listas', apps: 'Aplicaciones', settings: 'Ajustes', weather: 'El tiempo', calendar: 'Agenda', setup: 'Configurar Panel', menu: 'Menú', video: 'Vídeo', hogar: 'Casa inteligente', note: 'Nota adhesiva', gallery: 'Galería de widgets', music: 'Música y más', queue: 'A continuación', clock: 'Reloj' };
let idleT;
function openSheet(name, arg) { if (name === 'menu') refreshState(); sheet = { name, arg }; if (name === 'notifs') { unseen = false; updateBar(); } $('#sheet').hidden = false; redraw(true); idle(); }
function closeSheet() { if (testing) { N.soundTest(testing, false); testing = null; clearTimeout(testT); } sheet = null; $('#sheet').hidden = true; fill($('#sheet')); renderStack(); }
function idle() { clearTimeout(idleT); if (sheet && !['settings', 'setup', 'note'].includes(sheet.name)) idleT = setTimeout(() => { if (typing()) idle(); else closeSheet(); }, 120000); }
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
    return [h('div.row', { style: 'gap:1.6rem;margin-bottom:1.6rem' }, h('div.big', { style: 'font-size:5.5rem' }, deg(c.temperature_2m)), h('div.grow.nowx', null, h('b', null, `${WMO(c.weather_code)[0]} en ${S.city.name}`), h('span', null, `Sensación de ${deg(c.apparent_temperature)}. Actualizado a las ${clockText(wx.got)}. Datos de Open-Meteo.com.`))),
      h('h3', null, 'Próximas horas'), h('div.hours', null, H.time.slice(i0, i0 + 24).map((t, j) => h('div', null, h('div.dim', null, is24() ? pad(new Date(t * 1000).getHours()) + ' h' : hm(t * 1000).join(' ').replace(':00', '')), wIcon(H.weather_code[i0 + j], H.is_day[i0 + j]), h('b', null, deg(H.temperature_2m[i0 + j])), h('div.wet', null, H.precipitation_probability[i0 + j] + ' %')))),
      h('h3', null, 'Esta semana'), h('div.days', null, D.time.map((t, i) => h('div', null, i === 0 ? 'Hoy' : new Date(t * 1000).toLocaleDateString('es', { weekday: 'short' }), h('div', null, wIcon(D.weather_code[i])), h('b', null, deg(D.temperature_2m_max[i])), h('div.dim', null, deg(D.temperature_2m_min[i])), h('div.wet', null, D.precipitation_probability_max[i] + ' %'))))];
  },
  calendar() {
    if (!st.cal) return [h('p.empty', null, 'Panel necesita permiso para leer el calendario de la tablet.'), btn('Dar permiso', () => N.request('cal'), true)];
    if (!events.length) return h('p.empty', null, 'No hay eventos en los próximos 7 días.');
    let last = ''; return events.map(e => { const t = e.allDay ? allDayStart(e) : e.begin, d = dayName(Math.max(t, dayStart())), hd = d !== last && h('h3', null, d[0].toUpperCase() + d.slice(1)); last = d;
      return [hd, h('div.item', null, h('div.grow.ev', { style: '--c:' + e.color }, h('b', null, e.title), h('span', null, (e.allDay ? 'Todo el día' : `${clockText(e.begin)} a ${clockText(e.end)}`) + (e.place ? `, ${e.place}` : ''))))]; });
  },
  menu() {
    const slide = (icon, label, v, fn) => h('label', null, ic(icon), range(label, v, fn));
    const go = (i, l, f, on) => h('button.go' + (on ? '.on' : ''), { onclick: f }, h('span.round', null, ic(i)), l), to = n => () => openSheet(n);
    return [h('div.quick', null, slide('sun', 'Brillo', S.bright, setBright), slide('vol', 'Volumen', st.volume, setVol)),
      h('div.menu', null, go('home', 'Inicio', () => { closeSheet(); jump(0); }), go('dnd', S.dnd ? 'No molestar activado' : 'No molestar', () => { S.dnd = !S.dnd; save(); redraw(); }, S.dnd), go('moon', 'Modo noche', () => { closeSheet(); manualNight = true; checkNight(); }), go('gear', 'Ajustes', to('settings')),
        go('grid', 'Widgets', to('gallery')), go('bell', 'Notificaciones', to('notifs')), go('alarm', 'Alarmas', to('alarms')), go('list', 'Listas', to('lists')),
        go('cal', 'Agenda', to('calendar')), go('music', 'Música y más', to('music')), go('clock', 'Reloj', to('clock')), go('part', 'El tiempo', to('weather')), go('video', 'Vídeo', to('video')), go('bulb', 'Casa inteligente', to('hogar')),
        go('note', 'Nota adhesiva', to('note')), go('keys', 'Conversación', () => { closeSheet(); openChat(true); }), go('apps', 'Aplicaciones', to('apps')), go('chat', 'Claude', openClaude)),
      st.battery !== undefined && h('p.dim', null, `Batería ${st.battery} %${st.plugged ? ', cargando' : ''}`)];
  },
  music() {
    const inp = h('input', { type: 'text', placeholder: 'Artista, canción, álbum o lista', 'aria-label': 'Buscar música' }), go = () => { if (inp.value.trim()) { inp.blur(); playSong(inp.value.trim()); } };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    return [h('div.line', null, inp, btn('Reproducir', go, true)), !st.notif && setRow('Falta un permiso', 'Sin acceso a las notificaciones, Android no deja ver qué canción suena.', btn('Dar permiso', () => openSheet('setup'))),
      media && h('button.playing', { onclick: () => { closeSheet(); goTo('music'); } }, img(artSrc()), h('div.grow', null, h('span', null, `${media.playing ? 'Sonando' : 'En pausa'} en ${media.app}`), h('b', null, media.title), h('span', null, media.artist)), ic('right')),
      recent.length > 0 && [h('h3', null, 'Escuchado hace poco'), songs(recent, '.wrap')], h('h3', null, 'Tus apps'), h('div.big-apps', null, appRow(MUSICA)),
      h('h3', null, 'Opciones'), setRow('Mostrar la canción mientras suena', 'Panel se queda en la pantalla de música.', sw(S.musicPage, 'Mostrar la canción mientras suena', v => { S.musicPage = v; save(); })), recent.length > 0 && setRow('Historial', 'Solo se guarda en esta tablet.', btn('Borrar', () => { recent = []; localStorage.recent = '[]'; renderStack(); renderMusic(true); redraw(); }))];
  },
  queue() { return media && media.queue.length ? media.queue.map(q => h('button.qrow', { onclick: () => { N.mediaQueue(q.id); setTimeout(pollMedia, 600); closeSheet(); } }, h('div.grow', null, h('b', null, q.title), h('span', null, q.artist)), ic('play'))) : h('p.empty', null, 'La app de música no comparte su lista.'); },
  clock() {
    const put = (k, v) => { S[k] = v; save(); buildPages(); redraw(); };
    return [h('div.faces', null, Object.keys(FACES).map(k => h('button.facepick' + (S.face === k ? '.on' : ''), { 'aria-pressed': String(S.face === k), onclick: () => put('face', k) }, face(k), FACES[k]))),
      setRow('Color', null, h('div.tints', null, TINTS.map(([c, n]) => h('button.tint' + (S.tint === c ? '.on' : ''), { 'aria-label': n, 'aria-pressed': String(S.tint === c), style: '--c:' + c, onclick: () => put('tint', c) })))), setRow('Formato de hora', null, chips([[false, '12 h'], [true, '24 h']], is24(), v => { S.h24 = v; save(); lastMin = ''; tick(); })),
      setRow('Amanecer', 'En modo noche, la pantalla se aclara poco a poco 15 minutos antes de una alarma entre las 4 y las 9.', sw(S.sunrise, 'Amanecer', v => { S.sunrise = v; save(); })), setRow('Verlo ahora', null, btn('Ver el reloj', () => { closeSheet(); goTo('clock'); }, true))];
  },
  video() { return [h('div.big-apps', null, appRow(VIDEO)), h('div.acts', null, btn('Todas las aplicaciones', () => openSheet('apps')))]; },
  hogar() { return [h('p.empty', null, 'Panel no controla luces ni enchufes por sí solo. Abre desde aquí la app de tu casa.'), h('div.big-apps', null, appRow(HOGAR)), h('div.acts', null, btn('Todas las aplicaciones', () => openSheet('apps')))]; },
  note() { const t = h('textarea', { 'aria-label': 'Nota', placeholder: 'Escribe aquí', oninput: e => { S.note = e.target.value; save(); } }); t.value = S.note; return [t, h('div.acts', null, btn('Listo', closeSheet, true), btn('Borrar', () => { S.note = ''; save(); redraw(); }))]; },
  gallery() {
    const on = S.widgets.filter(w => WIDGETS[w]), put = l => { S.widgets = l; save(); buildPages(); redraw(); };
    const move = (i, d) => { const l = [...on]; [l[i], l[i + d]] = [l[i + d], l[i]]; put(l); };
    return [h('p.dim', { style: 'margin-bottom:1rem' }, 'Los dos primeros salen en la página principal, junto al saludo.'), on.map((w, i) => setRow(WIDGETS[w][0], i < 2 ? 'Página principal' : null, i > 0 && iconBtn('up', 'Subir ' + WIDGETS[w][0], () => move(i, -1)), i < on.length - 1 && iconBtn('down', 'Bajar ' + WIDGETS[w][0], () => move(i, 1)), on.length > 2 && btn('Quitar', () => put(on.filter(x => x !== w))))),
      on.length < Object.keys(WIDGETS).length && h('h3', null, 'Añadir'), Object.keys(WIDGETS).filter(w => !on.includes(w)).map(w => setRow(WIDGETS[w][0], null, btn('Añadir', () => put([...on, w]), true)))];
  },
  setup() {
    const ok = x => x ? h('span.check.yes', null, ic('check')) : null;
    const r = (t, d, on, what) => setRow(t, d, on ? ok(true) : btn('Permitir', () => N.request(what), true));
    return [h('p', { style: 'font-size:1.7rem;line-height:1.5;margin-bottom:1.2rem' }, 'Da los permisos que quieras usar. Puedes cambiarlos más tarde en Ajustes.'),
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
      h('h3', null, 'Aspecto'), setRow('Reloj', 'Esfera, color y amanecer.', btn('Cambiar', () => openSheet('clock'))), setRow('Widgets', 'Elige cuáles se ven y en qué orden.', btn('Abrir galería', () => openSheet('gallery'))), setRow('Cambiar de página sola', 'Alterna entre inicio, reloj con foto y noticias.', chips([[0, 'No'], [15, '15 s'], [20, '20 s'], [60, '1 min'], [300, '5 min']], S.turn, v => set('turn', v))), setRow('Tus fotos', st.photos ? `${st.photos} ${st.photos === 1 ? 'foto elegida' : 'fotos elegidas'}` : 'Salen a pantalla completa detrás del reloj.', st.photos > 0 && btn('Quitar', () => { N.clearPhotos(); st.photos = 0; photoI = -1; nextPhoto(); loadDaily(); redraw(); }), btn('Elegir fotos', () => N.pickPhotos(), true)), !st.photos && setRow('Foto del día', 'Fotos de Wikimedia Commons mientras no elijas las tuyas.', sw(S.daily, 'Foto del día', v => { set('daily', v); photoI = -1; if (v) loadDaily(); nextPhoto(); })), setRow('Titulares', 'Página de noticias de BBC Mundo.', sw(S.news, 'Titulares', v => { set('news', v); loadNews(); })),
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

/* ---------- brightness, volume and gestures ---------- */
function setBright(v) { S.bright = Math.max(2, Math.min(100, v)); save(); if (!nightOn) N.brightness(S.bright / 100); }
function setVol(v) { st.volume = Math.max(0, Math.min(100, v)); N.volume(st.volume); }
addEventListener('pointerdown', () => { idle(); touched = Date.now(); chatAwake(); }, true);
let ty = null;
addEventListener('touchstart', e => { ty = e.touches[0].clientY < innerHeight * .25 && !sheet && $('#voice').hidden && $('#ring').hidden && !nightOn ? e.touches[0].clientY : null; }, { passive: true });
addEventListener('touchmove', e => { if (ty !== null && e.touches[0].clientY - ty > 70) { ty = null; openChat(); } }, { passive: true });

/* ---------- night mode ---------- */
let dawn = 0, nightOn = false, manualNight = null, darkSince = 0, lightSince = 0;
function checkNight() {
  const n = new Date(), cur = pad(n.getHours()) + ':' + pad(n.getMinutes()); let want = false;
  if (S.night === 'time') want = S.from <= S.to ? cur >= S.from && cur < S.to : cur >= S.from || cur < S.to;
  if (S.night === 'light') { if (lux !== null && lux < 3) { darkSince = darkSince || Date.now(); lightSince = 0; } else if (lux !== null && lux > 10) { lightSince = lightSince || Date.now(); darkSince = 0; } want = nightOn ? !(lightSince && Date.now() - lightSince > 4000) : !!darkSince && Date.now() - darkSince > 20000; }
  if (manualNight !== null) { if (want === manualNight && S.night !== 'light') manualNight = null; else want = manualNight; }
  if (sheet || !$('#ring').hidden || voiceBusy) want = nightOn && want;
  const al = pending().find(a => a.kind === 'alarm'), hr = al && new Date(al.at).getHours(), k = S.sunrise && al && hr >= 4 && hr < 9 ? 1 - (al.at - Date.now()) / 9e5 : 0;
  if (nightOn && k > 0 && k <= 1) { want = manualNight !== false; dawn = k; $('#night').style.setProperty('--dawn', k); $('#night').classList.toggle('dawn', k > .3); if (want) N.brightness(Math.max(.01, k * .7)); } else if (dawn) { dawn = 0; $('#night').style.removeProperty('--dawn'); $('#night').classList.remove('dawn'); if (nightOn && $('#ring').hidden) N.brightness(.01); }
  if (want === nightOn) return;
  nightOn = want; $('#night').hidden = !want; N.brightness(want ? .01 : S.bright / 100); updateBar();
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
const chat = []; let chatAll = false, chatKeys = false;
function drawChat(live) {
  const v = $('#voice'), l = chatAll ? chat : chat.slice(-1), inp = chatKeys && h('input', { type: 'text', placeholder: 'Escribe una orden', 'aria-label': 'Escribe una orden' });
  const send = () => { const t = inp.value.trim(); if (t) ask(t); };
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  fill(v, h('header', null, iconBtn('x', 'Cerrar', closeChat), h('div.handle'), h('div', null, iconBtn('hist', 'Ver toda la conversación', () => { chatAll = !chatAll; drawChat(); }), iconBtn('keys', 'Escribir', () => { N.stopListen(); chatKeys = !chatKeys; drawChat(); }))),
    h('div.talk', null, l.map(m => [m.me && h('div.said', null, m.me), h('div.answer', { 'aria-live': 'polite' }, m.ai)]), live && h('div.answer', null, live), !l.length && !live && h('div.answer', null, '¿En qué te ayudo?')),
    h('footer', null, inp ? [inp, btn('Enviar', send, true)] : h('button.icon.mic', { 'aria-label': 'Hablar', onclick: listen }, ic('mic'))));
  v.hidden = false; const t = v.querySelector('.talk'); t.scrollTop = t.scrollHeight; if (inp) inp.focus();
}
function openChat(all) { clearTimeout(voiceT); chatAll = !!all; chatKeys = false; drawChat(); endVoice(30000); }
function closeChat() { clearTimeout(voiceT); N.stopListen(); N.hush(); $('#voice').hidden = true; chatKeys = false; voiceBusy = false; updateBar(); }
function chatAwake() { if (!$('#voice').hidden && voiceT && !$('#bar').classList.contains('listen')) endVoice(30000); }
function say(me, ai) { chat.push({ me, ai }); if (chat.length > 40) chat.shift(); chatAll = false; chatKeys = false; drawChat(); }
function endVoice(ms) { clearTimeout(voiceT); voiceT = setTimeout(() => { if (typing()) endVoice(30000); else closeChat(); }, ms); }
function ask(text) { const a = run(text); voiceBusy = false; updateBar(); if (!a) { closeChat(); return; } say(text, a); N.speak(a); endVoice(Math.max(8000, a.length * 90)); }
function listen() { if (!st.mic) { N.request('mic'); return; } clearTimeout(voiceT); voiceT = null; voiceBusy = true; chatAll = false; chatKeys = false; updateBar(); drawChat('Te escucho'); N.listen(); }
function onVoice(v) {
  if (v.state === 'ready' && voiceBusy) drawChat('Te escucho');
  else if (v.state === 'partial' && voiceBusy) { drawChat(' '); fill($('#voice .talk'), h('div.said', null, v.text)); }
  else if (v.state === 'final') { if (v.text) ask(v.text); else onVoice({ state: 'error', text: 'No te he oído. Toca el micrófono y prueba otra vez.' }); }
  else if (v.state === 'error' && !$('#voice').hidden) { voiceBusy = false; updateBar(); drawChat(v.text); endVoice(8000); }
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
    case 'play': { const r = playSong(c.query); return r === 'here' ? `Busco ${c.query}.` : r === 'out' ? '' : 'No encuentro una app de música que admita búsquedas.'; }
    case 'dnd': S.dnd = c.on; save(); return c.on ? 'No molestar activado.' : 'No molestar desactivado.';
    case 'night': manualNight = c.on; setTimeout(checkNight, 6000); return c.on ? 'Buenas noches.' : 'Modo noche desactivado.';
    case 'time': return `${/^la /.test(spoken(now)) ? 'Es' : 'Son'} ${spoken(now)}.`;
    case 'date': return `Hoy es ${longDate(now)}.`;
    case 'weather': { if (!S.city) { openSheet('settings'); return 'Primero elige tu ciudad en Ajustes.'; } if (!fresh()) return 'Ahora mismo no tengo datos del tiempo.'; openSheet('weather'); const d = wx.daily, i = c.day, r = d.precipitation_probability_max[i]; return `${i === 0 ? `Ahora hay ${Math.round(wx.current.temperature_2m)} grados en ${S.city.name}. Hoy` : i === 1 ? 'Mañana' : 'Pasado mañana'}: ${WMO(d.weather_code[i])[0].toLowerCase()}, mínima de ${Math.round(d.temperature_2m_min[i])} y máxima de ${Math.round(d.temperature_2m_max[i])}. ${r >= 20 ? `Probabilidad de lluvia del ${r} por ciento.` : 'No se espera lluvia.'}`; }
    case 'calendar': { if (!st.cal) { openSheet('calendar'); return 'Primero necesito permiso para ver el calendario.'; } const a = dayStart(c.day), b = dayStart(c.day + 1), e = events.filter(x => { const s = x.allDay ? allDayStart(x) : x.begin, f = x.allDay ? s + (x.end - x.begin) : x.end; return s < b && f > a; }); openSheet('calendar'); const w = c.day ? 'Mañana' : 'Hoy'; return e.length ? `${w} tienes ${joinY(e.map(x => x.title + (x.allDay ? '' : ' a ' + spoken(x.begin))))}.` : `${w} no tienes eventos.`; }
    case 'news': return news.length ? 'Titulares de BBC Mundo. ' + news.slice(0, 4).map(n => n.title).join('. ') + '.' : 'Ahora mismo no tengo titulares.';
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
const still = m => m && JSON.stringify({ ...m, pos: 0, at: 0 });
function pollMedia() {
  const m = J(N.media(), null), was = media; if (m) m.at = Date.now(); media = m; if (still(m) === still(was)) return;
  if (!m !== !was) buildPages();
  if (m && (!was || m.title !== was.title)) setTimeout(() => { artV++; renderStack(); renderMusic(); }, 2500); // the cover can arrive after the title
  renderStack(); renderMusic();
  if (S.musicPage && m && m.playing && !(was && was.playing) && !sheet && !nightOn && $('#ring').hidden && (Date.now() - wanted < 30000 || Date.now() - touched > 15000)) goTo('music');
}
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
    case 'photos': refreshState(); photoI = -1; nextPhoto(); if (sheet) redraw(); break;
    case 'resume': testing = null; appList = null; refreshState(); notifs = J(N.notifications(), []); loadEvents(); pollMedia(); onRing(st.ringing); lastMin = ''; tick(); updateBar(); if (sheet && !typing()) redraw(); break;
    case 'home': touched = Date.now(); closeSheet(); closeChat(); jump(0); break;
    case 'back': touched = Date.now(); if (!$('#voice').hidden) closeChat(); else if (sheet) closeSheet(); else jump(0); break;
  }
};

$('#weather').addEventListener('click', () => openSheet(S.city ? 'weather' : 'setup'));
loadEvents(); buildPages(); renderWeather(); updateBar(); N.brightness(S.bright / 100);
loadWeather(); loadNews(); loadDaily(); $('#clock').addEventListener('click', () => goTo('clock')); addEventListener('resize', onPage); onRing(st.ringing); pollMedia();
setInterval(tick, 1000); setInterval(pollMedia, 3000); setInterval(checkNight, 5000); setInterval(turn, 1000); setInterval(loadDaily, 12 * 36e5);
setInterval(loadWeather, 20 * 60000); setInterval(loadNews, 30 * 60000); setInterval(() => { loadEvents(); renderStack(); }, 5 * 60000);
if (!S.setup) openSheet('setup');
