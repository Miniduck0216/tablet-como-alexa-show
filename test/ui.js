// Drives the real page in Chromium with a stand-in for Android. Sample data only.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const out = process.argv[2] || '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
const A = path.join(__dirname, '../assets');
const mock = () => {
  const now = Date.now(), H = 36e5, log = window.log = []; let al = [], id = 0;
  const day0 = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000), hrs = [...Array(168).keys()];
  const wx = { current: { temperature_2m: 23.4, apparent_temperature: 24, weather_code: 2, is_day: 1 }, hourly: { time: hrs.map(i => day0 + i * 3600), temperature_2m: hrs.map(i => 20 + 6 * Math.sin(i / 4)), weather_code: hrs.map(i => [0, 2, 3, 61, 95][i % 5]), precipitation_probability: hrs.map(i => i * 7 % 90), is_day: hrs.map(i => +(i % 24 > 6 && i % 24 < 19)) },
    daily: { time: [0, 1, 2, 3, 4, 5, 6].map(i => day0 + i * 86400), weather_code: [2, 61, 3, 0, 1, 80, 95], temperature_2m_max: [27, 24, 25, 28, 29, 26, 24], temperature_2m_min: [17, 16, 16, 18, 19, 17, 16], precipitation_probability_max: [10, 70, 25, 0, 5, 60, 80] } };
  const n = (k, app, title, text, min, a = []) => ({ key: k, pkg: app, app, title, text, time: now - min * 6e4, call: false, large: false, actions: a });
  window.ns = [n('1', 'WhatsApp', 'Laura', '¿Llegas a cenar? Hago pasta', 2, [{ title: 'Responder', reply: true }, { title: 'Marcar como leído', reply: false }]), n('2', 'Gmail', 'Tu pedido está en camino', 'Llegará mañana entre las 10:00 y las 14:00.', 25), n('3', 'Calendar', 'Reunión de equipo', 'Empieza en 30 minutos', 31)];
  const emit = (t, d) => setTimeout(() => window.onNative && onNative(t, d), 5);
  const calls = { state: () => JSON.stringify({ notif: !window.fresh, mic: true, cal: true, post: true, h24: true, photos: 0, battery: 99, plugged: true, volume: 40, alarmVolume: 70, sounds: { alarm: 'Amanecer', timer: '' }, ringing: [] }), notifications: () => JSON.stringify(ns), media: () => window.quiet ? 'null' : JSON.stringify({ title: 'Clair de lune', artist: 'Claude Debussy', album: 'Suite bergamasque', playing: true, pkg: 'Spotify', app: 'Spotify', art: true, dur: 294000, pos: 33000, speed: 1, seek: true, find: true, actions: [{ id: 'shuffle', name: 'Aleatorio', icon: 1 }, { id: 'like', name: 'Me gusta', icon: 2 }], queue: [{ id: '7', title: 'Arabesque n.º 1', artist: 'Claude Debussy' }, { id: '8', title: 'Gymnopédie n.º 1', artist: 'Erik Satie' }] }), mediaSeek: () => true, mediaAction: () => true, mediaQueue: () => true, mediaFind: () => true, mediaCmd: () => true,
    alarms: () => JSON.stringify(al), alarmSave: s => { const o = JSON.parse(s); if (!o.id) o.id = 'a' + ++id; if (o.enabled === undefined) o.enabled = true; if ('hour' in o) { const d = new Date(); d.setHours(o.hour, o.min, 0, 0); if (d <= Date.now()) d.setDate(d.getDate() + 1); o.at = +d; } al = al.filter(x => x.id !== o.id).concat(o); emit('alarms', al); }, alarmDelete: i => { al = al.filter(x => x.id !== i); emit('alarms', al); },
    calendar: () => JSON.stringify([{ title: 'Dentista', begin: now + 5 * H, end: now + 6 * H, allDay: false, place: 'Centro', color: '#F6BF26' }, { title: 'Cumpleaños de Marta', begin: (day0 + 86400) * 1000, end: (day0 + 172800) * 1000, allDay: true, place: '', color: '#33B679' }]),
    apps: () => JSON.stringify(['YouTube', 'Spotify', 'WhatsApp', 'Netflix', 'Gmail', 'Cámara', 'Google Home', 'Galería'].map(l => ({ pkg: l, label: l }))),
    http: (i, u) => emit('http', { id: i, body: u.includes('geocoding') ? JSON.stringify({ results: [{ name: 'Bogotá', admin1: 'Bogotá D.C.', country: 'Colombia', latitude: 4.6, longitude: -74 }] }) : u.includes('open-meteo') ? JSON.stringify(wx) : u.includes('wikimedia') ? JSON.stringify({ image: { image: { source: 'https://upload.wikimedia.org/wikipedia/commons/4/44/Foto' + u.slice(-2) + '.jpg?x', width: 4000, height: 2600 }, thumbnail: { source: 'https://thumb.wikimedia.org/' + u.slice(-2) + '.jpg' }, artist: { name: 'Autor de ejemplo' }, license: { type: 'CC BY-SA 4.0' } } }) : '<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><title>x</title>' + ['Titular de ejemplo para comprobar cómo se ve una noticia de dos líneas', 'Otro titular de ejemplo', 'Un tercer titular de ejemplo algo más largo'].map((t, i) => `<item><title>${t}</title><link>https://ejemplo.test/${i}</link><media:thumbnail url="https://ichef.bbci.co.uk/ace/ws/240/cpsprodpb/${i}.jpg"/></item>`).join('') + '</channel></rss>' }), openApp: () => true, openUrl: () => true, openClaude: () => true, notifOpen: () => true, notifAct: () => true, playSearch: () => true, webSearch: () => true };
  window.Native = new Proxy({}, { get: (_, k) => (...a) => { log.push([k, ...a]); return calls[k] ? calls[k](...a) : undefined; } });
};
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (size, time, store) => {
    const c = await b.newContext({ viewport: size, deviceScaleFactor: 2, locale: 'es-ES', hasTouch: true, timezoneId: 'America/Bogota' }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
    await p.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(A, u.pathname.slice(1)); if (/^.web\/.*upload/.test(u.pathname) && u.pathname.includes('Foto2')) return r.fulfill({ status: 404, body: '' });
      if (/^.(web|art)\//.test(u.pathname)) { const c = [...u.pathname].reduce((a, x) => a * 31 + x.charCodeAt(0) & 1023, 7) % 360; return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${u.pathname[1] === 'a' ? 800 : 500}"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="hsl(${c} 60% 72%)"/><stop offset="1" stop-color="hsl(${c + 50} 55% 38%)"/></linearGradient></defs><rect width="800" height="800" fill="url(#g)"/><circle cx="560" cy="170" r="70" fill="#fff8"/><path d="M0 420L230 210 400 380 560 270 800 460V800H0z" fill="hsl(${c + 70} 45% 24%)"/></svg>` }); }
      if (/^.act\//.test(u.pathname)) return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="' + (u.pathname.endsWith('1') ? 'M4 7h4l8 10h4M4 17h4l8-10h4M17 4l3 3-3 3M17 14l3 3-3 3' : 'M12 20C2 13 4 5 9 5q2 0 3 2 1-2 3-2c5 0 7 8-3 15z') + '"/></svg>' });
      if (/^.icon\//.test(u.pathname)) { const n = decodeURIComponent(u.pathname.split('/')[2]), c = [...n].reduce((a, x) => a * 31 + x.charCodeAt(0) & 1023, 7) % 360; return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" rx="2.4" fill="hsl(${c} 45% 45%)"/><text x="5" y="7" font-size="5.5" font-family="sans-serif" fill="#fff" text-anchor="middle">${n[0]}</text></svg>` }); } return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
    await p.clock.install({ time: new Date(time) });
    if (store) await p.addInitScript(s => { localStorage.panel = localStorage.panel || JSON.stringify(s); }, store); else await p.addInitScript(() => { window.fresh = true; });
    await p.addInitScript(mock); await p.goto('https://panel.local/index.html'); await p.clock.runFor(1500); return p;
  };
  const shot = async (p, n) => { p = await p; await new Promise(r => setTimeout(r, 900)); await p.screenshot({ path: `${out}/${n}.png` }); }; // CSS animations run on real time
  const store = { setup: true, city: { name: 'Bogotá', lat: 4.6, lon: -74 }, night: 'light' }, L = { width: 1280, height: 800 };
  // Each part has its own page, so they run at the same time
  const start = async () => { const p = await open(L, '2026-12-30T17:40:00-05:00', store); return { p, say: talker(p) }; };
  const talker = p => async t => { await p.click('#top .mic'); await p.evaluate(x => onNative('voice', { state: 'final', text: x }), t); await p.clock.runFor(100); return p.locator('#voice .answer').last().textContent(); };
  const basics = async () => { const { p, say } = await start(); await shot(p, '1-inicio');
  assert.match(await say('pon un temporizador de diez minutos para la pasta'), /10 minutos, pasta/); await shot(p, '2-voz'); await p.clock.runFor(9000);
  assert.match(await say('despiértame a las siete y media'), /mañana a las 7 y media de la mañana/); await p.clock.runFor(9000);
  assert.match(await say('añade leche y pan a la lista de la compra'), /leche y pan/); await p.clock.runFor(9000);
  assert.match(await say('¿va a llover mañana?'), /70 por ciento/); await p.clock.runFor(15000); await shot(p, '3-tiempo');
  await p.evaluate(() => onNative('home', null)); await p.clock.runFor(100);
  await p.evaluate(() => onNative('notif', { ...ns[0], key: '9', title: 'Laura', text: '<b>¿Traes pan?</b> Y algo de postre', time: Date.now(), alert: true })); await p.clock.runFor(700); await shot(p, '4-aviso');
  assert.equal(await p.locator('#bar.notify').count(), 1);
  await p.click('#banner .btn'); await p.clock.runFor(500); assert.equal(await p.evaluate(() => document.activeElement.placeholder), 'Responder');
  await p.keyboard.type('Voy'); await p.keyboard.press('Enter'); assert.deepEqual(await p.evaluate(() => log.filter(l => l[0] === 'notifAct').pop()), ['notifAct', '9', 0, 'Voy']); await p.clock.runFor(11000); await shot(p, '5-notificaciones');
  for (const s of ['alarms', 'lists', 'apps', 'settings', 'calendar', 'gallery', 'video', 'hogar', 'note', 'music', 'queue', 'clock']) { await p.evaluate(x => openSheet(x), s); await p.clock.runFor(4000); await shot(p, '6-' + s); }
  await p.evaluate(() => onNative('home', null)); await p.clock.runFor(500); await p.click('#top .icon >> nth=0'); await p.clock.runFor(300); assert.equal(await p.locator('.menu .go').count(), 18); await shot(p, '7-menu'); await p.evaluate(() => onNative('back', null));
  await p.click('#top .claude'); assert(await p.evaluate(() => log.some(l => l[0] === 'openClaude')));
  await p.evaluate(() => openSheet('alarms')); await p.click('.set:has-text("temporizadores") .btn.main'); assert.deepEqual(await p.evaluate(() => log.filter(l => l[0] === 'soundPick').pop()), ['soundPick', 'timer', false]);
  await p.click('.set:has-text("recordatorios") .btn >> nth=0'); assert.deepEqual(await p.evaluate(() => log.filter(l => l[0] === 'soundTest').pop()), ['soundTest', 'alarm', true]);
  await p.locator('.set >> nth=-1').scrollIntoViewIfNeeded(); await shot(p, '6-sonido');
  await p.evaluate(() => onNative('home', null)); assert.deepEqual(await p.evaluate(() => log.filter(l => l[0] === 'soundTest').pop()), ['soundTest', 'alarm', false]);
  await p.evaluate(() => onNative('ring', [{ kind: 'timer', label: 'pasta' }])); await shot(p, '8-suena'); await p.click('#ring .btn.main'); assert(await p.evaluate(() => log.some(l => l[0] === 'ringStop')));
  };
  const music = async () => { const { p, say } = await start(); await say('pon un temporizador de diez minutos para la pasta'); await p.clock.runFor(9000); await say('añade leche y pan a la lista de la compra'); await p.clock.runFor(9000);
  // music: progress, seeking, Spotify's own buttons, queue, history, search without leaving Panel
  const last = n => p.evaluate(x => log.filter(l => l[0] === x).pop(), n), go = async id => { await p.evaluate(x => goTo(x), id); await p.clock.runFor(1200); };
  await go('music'); assert.match(await p.textContent('#mtime'), /^00:\d\d \/ 04:54$/); await shot(p, 'm-musica');
  await p.evaluate(() => { const b = document.querySelector('#mbar'); b.value = 120000; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('change')); }); assert.deepEqual(await last('mediaSeek'), ['mediaSeek', 120000]);
  await p.click('.mctl [aria-label=Aleatorio]'); assert.deepEqual(await last('mediaAction'), ['mediaAction', 'shuffle']);
  await p.click('.mctl [aria-label="A continuación"]'); await p.clock.runFor(100); await p.click('.qrow >> nth=1'); assert.deepEqual(await last('mediaQueue'), ['mediaQueue', '8']);
  assert.match(await p.evaluate(() => localStorage.recent), /Clair de lune.*data:image\/jpeg/);
  await p.evaluate(() => { recent = [['Clair de lune', 'Claude Debussy'], ['La vie en rose', 'Édith Piaf'], ['Así fue', 'Isabel Pantoja'], ['Oye cómo va', 'Tito Puente'], ['Volver', 'Carlos Gardel'], ['Chan chan', 'Compay Segundo']].map(([title, artist], i) => ({ title, artist, app: 'Spotify', art: 'art/' + title })); artV++; renderMusic(true); }); await shot(p, 'm-musica2');
  assert(await p.evaluate(() => document.querySelector('#mbar').getBoundingClientRect().right < innerWidth), 'music page fits');
  await p.evaluate(() => onNative('home', null)); await p.clock.runFor(500); assert.match(await say('pon música de Buena Vista Social Club'), /Busco/); assert.match((await last('mediaFind'))[1], /buena vista/i); await p.clock.runFor(9000);
  await p.evaluate(() => onNative('home', null)); await p.clock.runFor(60000); assert(await p.evaluate(() => document.body.classList.contains('atmusic')), 'left alone, it shows the song'); 
  // clock faces and the other pages
  await go('clock'); await shot(p, 'r-foto'); assert.equal(await p.locator('#s-clock .photo.on').count(), 1);
  for (const f of ['digital', 'stack', 'analog']) { await p.evaluate(x => { openSheet('clock'); document.querySelectorAll('.facepick')[Object.keys(FACES).indexOf(x)].click(); closeSheet(); }, f); await p.clock.runFor(300); await go('clock'); await shot(p, 'r-' + f); }
  await go('news'); await shot(p, 'n-noticias'); assert.equal(await p.locator('#s-news .photo.on').count(), 1); await p.click('#newstitle'); assert.match((await last('openUrl'))[1], /^https/);
  for (const i of [1, 2, 3]) { await p.evaluate(x => jump(x), i); await p.clock.runFor(1000); await shot(p, 'w-' + i); }
  await p.evaluate(() => onNative('home', null)); await p.clock.runFor(600);
  await p.evaluate(() => onNative('lux', 0)); await p.clock.runFor(30000); assert(await p.isVisible('#night')); await shot(p, '9-noche'); await p.evaluate(() => onNative('lux', 200)); await p.clock.runFor(10000); assert(!(await p.isVisible('#night')));
  };
  const rest = [async () => {
  // sunrise: the dark screen brightens before a morning alarm
  const p = await open(L, '2026-12-30T06:20:00-05:00', { ...store, night: 'time', from: '22:00', to: '07:00' }); assert(await p.isVisible('#night')); await p.evaluate(() => Native.alarmSave(JSON.stringify({ kind: 'alarm', hour: 6, min: 40, days: [] }))); await p.clock.runFor(12 * 60000);
  const dim = await p.evaluate(() => log.filter(l => l[0] === 'brightness').pop()[1]); assert(dim > .2 && dim < .6, 'amanecer ' + dim); await shot(p, '9-amanecer'); },
  async () => shot(await open(L, '2026-12-30T11:00:00-05:00', { ...store, h24: false }), 'c-dia'),
  async () => shot(await open(L, '2026-12-30T22:58:00-05:00', { ...store, h24: false }), 'c-noche'),
  async () => shot(await open(L, '2026-12-30T11:00:00-05:00'), '0-configurar'),
  async () => shot(await open({ width: 800, height: 1280 }, '2026-12-30T21:15:00-05:00', { ...store, h24: false }), 'v-vertical')];
  await Promise.all([basics, music, ...rest].map(f => f()));
  await b.close(); if (errs.length) { console.log('ERRORES', [...new Set(errs)]); process.exit(1); } console.log('ui ok');
})().catch(e => { console.error(e); process.exit(1); });
