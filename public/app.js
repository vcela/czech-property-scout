// Reality na mapě – frontend (Leaflet, bez build kroku)
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  water: '<svg viewBox="0 0 24 24"><path d="M12 2.7l5.7 5.6a8 8 0 1 1-11.4 0z"/></svg>',
  train: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M9 13h.01M15 13h.01M8 20l-2 2M16 20l2 2M9 16l-1 4M15 16l1 4"/></svg>',
  bus: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 18v3M16 18v3M8 14.5h.01M16 14.5h.01"/></svg>',
  car: '<svg viewBox="0 0 24 24"><path d="M5 16h14v-4l-2-5H7l-2 5z"/><path d="M5 12h14"/><circle cx="8" cy="16" r="2"/><circle cx="16" cy="16" r="2"/></svg>',
  flood: '<svg viewBox="0 0 24 24"><path d="M2 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 3h7v7M10 14 21 3M19 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/></svg>',
  signal: '<svg viewBox="0 0 24 24"><path d="M4 20v-3M9 20v-7M14 20v-11M19 20V4"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>',
  dam: '<svg viewBox="0 0 24 24"><path d="M4 4h4l3 16H4z"/><path d="M12.500 9c1.900-1.500 3.400 1.500 5.300 0s2.200-.5 3.200 0M13.500 14c1.700-1.500 2.800 1.500 4.500 0s2-.5 3 0M14.500 19c1.500-1.500 2.400 1.500 3.700 0s1.800-.5 2.800 0"/></svg>',
  river: '<svg viewBox="0 0 24 24"><path d="M3 6c3 0 3 3 6 3s3-3 6-3 3 3 6 3M3 14c3 0 3 3 6 3s3-3 6-3 3 3 6 3"/></svg>',
};
const STATUS = { 'nový': 'Nový', 'zajímavý': 'Zajímavý', 'prohlídka': 'Na prohlídku', 'zamítnutý': 'Zamítnutý' };
// přepínač nahoře: skupiny typů (Chata a Chalupa sledujeme dohromady)
const KINDS = [['all', 'Vše', null], ['house', 'Domy', ['Dům']], ['cottage', 'Chaty', ['Chata', 'Chalupa']], ['land', 'Pozemky', ['Pozemek']], ['flat', 'Byty', ['Byt']]];
const kindOf = (l) => KINDS.find((k) => k[2]?.includes(l.features?.type))?.[0] || 'house';
const PRAHA = [50.0833, 14.4213];

const fmtDist = (m) => (m == null ? '–' : m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.0', '').replace('.', ',')} km`);
const fmtPrice = (p) => (p ? `${(p / 1e6).toFixed(p < 1e7 ? 2 : 1).replace('.', ',')} mil. Kč` : 'cena na dotaz');
const fmtPriceShort = (p) => (p ? `${(p / 1e6).toFixed(1).replace('.', ',')} M` : '?');
const isRent = (l) => (l.deal || l.features?.deal) === 'pronájem';
const fmtListPrice = (l) => (isRent(l) ? (l.price ? `${l.price.toLocaleString('cs')} Kč/měs.` : l.priceText || 'nájem na dotaz') : l.price ? fmtPrice(l.price) : l.priceText || fmtPrice(null));
const fmtPinPrice = (l) => (isRent(l) ? (l.price ? `${l.price < 1e4 ? (l.price / 1e3).toFixed(1).replace('.', ',').replace(',0', '') : Math.round(l.price / 1e3)} tis./m.` : 'nájem') : fmtPriceShort(l.price));

const bestSignal = (g) => (g.signal ? Math.max(...Object.values(g.signal).map((o) => o['4g'] || 0)) : null);
const pubMin = (g, k) => Math.min(g.transit?.[k]?.train?.total ?? Infinity, g.transit?.[k]?.bus?.total ?? Infinity);
const fmtMin = (m) => (m == null || m === Infinity ? '–' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);

let listings = [], selectedId = null, pickMode = false;
const state = JSON.parse(localStorage.getItem('rm.state') || '{}');
state.f ||= { hideRejected: true };
state.f.kind ||= 'all';
state.sort ||= 'rating';
const persist = () => localStorage.setItem('rm.state', JSON.stringify(state));

// ---------- mapa ----------
const hadView = !!state.view;
const map = L.map('map', { zoomControl: false }).setView(state.view?.c || [49.8, 14.0], state.view?.z || 9);
map.on('moveend', () => { const c = map.getCenter(); state.view = { c: [+c.lat.toFixed(4), +c.lng.toFixed(4)], z: map.getZoom() }; persist(); }); // příště začít tam, kde se skončilo
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
const osmAttr = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
// Vlastní dlaždice z ArcGIS MapServeru s přebarvením vrstev (dynamicLayers) → voda výrazně modře
const ArcTiles = L.TileLayer.extend({
  getTileUrl(c) {
    const R = 20037508.342789244, d = (2 * R) / 2 ** c.z, x0 = -R + c.x * d, y1 = R - c.y * d;
    return `${this._url}/export?bbox=${x0},${y1 - d},${x0 + d},${y1}&bboxSR=3857&imageSR=3857&size=512,512&dpi=192&format=png32&transparent=true&f=image&dynamicLayers=${encodeURIComponent(JSON.stringify(this.options.dyn))}`;
  },
});
const line = (color, width, style = 'esriSLSSolid') => ({ type: 'esriSLS', style, color, width });
const fill = (color, outline) => ({ type: 'esriSFS', style: 'esriSFSSolid', color, outline });
const WATER_FILL = fill([28, 126, 214, 235], line([12, 80, 160, 255], 1.2));
const dyn = (id, renderer) => ({ id, source: { type: 'mapLayer', mapLayerId: id }, drawingInfo: { renderer } });
const waterLayer = L.layerGroup([
  // ZABAGED (ČÚZK): každý potok a rybník, zobrazuje se od přiblížení 12
  new ArcTiles('https://ags.cuzk.gov.cz/arcgis/rest/services/ZABAGED_POLOHOPIS/MapServer', {
    minZoom: 12, maxZoom: 19, tileSize: 256, attribution: 'ČÚZK ZABAGED',
    dyn: [
      dyn(132, { type: 'simple', symbol: WATER_FILL }),
      dyn(131, { type: 'simple', symbol: fill([28, 126, 214, 90]) }), // bažiny
      dyn(93, {
        type: 'uniqueValue', field1: 'typtoku_p', field2: 'vydattok_p', fieldDelimiter: ',',
        uniqueValueInfos: [
          { value: 'povrchový splavný,stálý', symbol: line([12, 80, 200, 255], 6) },
          { value: 'povrchový nesplavný,stálý', symbol: line([28, 126, 214, 255], 3) },
          { value: 'povrchový nesplavný,občasný', symbol: line([28, 126, 214, 200], 1.5, 'esriSLSDash') },
        ],
      }),
    ],
  }),
  // VÚV: hlavní řeky a nádrže pro oddálenou mapu
  new ArcTiles('https://ags.vuv.cz/arcgis/rest/services/isvs_voda/isvs_voda/MapServer', {
    minZoom: 5, maxZoom: 11, tileSize: 256, attribution: 'VÚV T.G.M.',
    dyn: [dyn(5, { type: 'simple', symbol: WATER_FILL }), dyn(6, { type: 'simple', symbol: line([28, 126, 214, 230], 1.6) })],
  }),
]);
const base = {
  'Tlumená (voda vynikne)': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osmAttr, className: 'muted' }),
  'Základní barevná': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osmAttr }),
  'Topografická (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap' }),
  'Letecká': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri World Imagery' }),
  'Turistická / terén': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: osmAttr + ', SRTM | OpenTopoMap' }),
};
const VUV_WMS = 'https://ags.vuv.cz/arcgis/services/isvs_voda/isvs_voda/MapServer/WMSServer';
const overlays = {
  'Voda – řeky, potoky, rybníky (zvýrazněno)': waterLayer,
  'Záplavová území Q5–Q500': L.tileLayer.wms(VUV_WMS, { layers: '12,13,14,15,11', format: 'image/png', transparent: true, opacity: 0.55, minZoom: 12, attribution: 'VÚV T.G.M.' }),
  ...Object.fromEntries(['4g', '5g'].flatMap((t) => [['01', 'T-Mobile'], ['02', 'O2'], ['03', 'Vodafone']].map(([c, n]) =>
    [`Signál ${n} ${t.toUpperCase()} (ČTÚ)`, L.tileLayer.wms('https://vportal.ctu.gov.cz/geo/mc10/wms', { layers: `mc10:cp_${c}_${t}_t`, format: 'image/png', transparent: true, opacity: 0.55, attribution: 'ČTÚ – simulace pokrytí' })]))),
  'Železnice a stanice': L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: 'OpenRailwayMap' }),
};
const lyr = state.layers2 || { base: 'Tlumená (voda vynikne)', on: ['Voda – řeky, potoky, rybníky (zvýrazněno)', 'Záplavová území Q5–Q500'] };
(base[lyr.base] || base['Tlumená (voda vynikne)']).addTo(map);
lyr.on.forEach((n) => overlays[n]?.addTo(map));
L.control.layers(base, overlays, { position: 'topright', collapsed: true }).addTo(map);
const saveLyr = () => { state.layers2 = lyr; persist(); };
map.on('baselayerchange', (e) => { lyr.base = e.name; saveLyr(); });
map.on('overlayadd', (e) => { lyr.on = [...new Set([...lyr.on, e.name])]; saveLyr(); });
map.on('overlayremove', (e) => { lyr.on = lyr.on.filter((n) => n !== e.name); saveLyr(); });

const markersLayer = L.layerGroup().addTo(map);
const contextLayer = L.layerGroup().addTo(map);

// ---------- API (api.php na hostingu) ----------
let owner = false, weights = null, pwLogin = false, profile = '', inboxCount = 0;
async function call(a, body) {
  const r = await fetch(`api.php?a=${a}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RM': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server vrátil neplatnou odpověď (HTTP ${r.status})` }));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Chyba'), j);
  return j;
}
function toast(msg, error = false, ms = 4000) {
  const t = $('#toast');
  t.innerHTML = msg; t.className = 'toast' + (error ? ' error' : ''); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
// vlastnosti se počítají vždy aktuální logikou z parametrů inzerátu; ruční opravy mají přednost
// údaje, které AI vyčetla z textu, doplní jen to, co se nepodařilo rozpoznat z parametrů
const AI_FEATS = ['electricity', 'water', 'sewer', 'gas', 'heating', 'ownLand'];
const prepare = (l) => {
  l.hay = null;
  if (dams.length) l.dams = l.lat ? Dams.near(l.lat, l.lng, dams) : [];
  if (!l.params) return l;
  const f = Scrape.detectFeatures(l), ai = l.aiFacts || {};
  for (const k of AI_FEATS) if (f[k] == null && ai[k] != null) f[k] = ai[k];
  if (l.deal) f.deal = l.deal;
  l.features = { ...f, ...(l.featureOverrides || {}) };
  return l;
};
let scores = new WeakMap(); // řazení a filtry se na body ptají opakovaně; při každém render() se počítají znovu
const sc = (l) => { let r = scores.get(l); if (!r) scores.set(l, (r = score(l, weights))); return r; };
async function load() {
  let me;
  let st;
  [listings, me, st] = await Promise.all([call('list'), call('me'), call('settings')]);
  ({ owner, password: pwLogin } = me);
  ({ weights, profile, inbox: inboxCount } = st);
  renderInboxBtn();
  listings.forEach(prepare);
  document.body.classList.toggle('owner', owner);
  renderAuth();
  render();
  loadDams().then(() => { render(); work(); });
  schedulePoll();
}
// návštěvníci: když vlastník právě něco počítá, obnovovat seznam
function schedulePoll() {
  clearTimeout(schedulePoll.t);
  if (!owner && listings.some((l) => l.geo?.status === 'pending')) schedulePoll.t = setTimeout(async () => {
    const fresh = await call('list').catch(() => null);
    if (fresh) { listings = fresh.map(prepare); render(); }
    schedulePoll();
  }, 15000);
}
function upsert(l) {
  prepare(l);
  const i = listings.findIndex((x) => x.id === l.id);
  if (i >= 0) listings[i] = l; else listings.unshift(l);
  render();
  work();
}
// analýza okolí běží v prohlížeči vlastníka, jedna po druhé; výsledek se uloží na server
let working = false;
async function work() {
  if (!owner || working) return;
  const l = listings.find((x) => x.lat && (x.geo?.status === 'pending' || (x.geo?.v || 1) < Geo.GEO_VERSION));
  if (!l) return;
  working = true;
  const onlySignal = (l.geo?.v || 1) === 2 && l.geo.status !== 'pending';
  if (!onlySignal && l.geo?.status !== 'pending') { l.geo = { ...l.geo, status: 'pending' }; render(); }
  let geo;
  if ((l.geo?.v || 1) === 2 && l.geo.status !== 'pending') { // starší analýza: doplnit jen signál, zbytek platí
    try { geo = { ...l.geo, signal: await Geo.signal(l.lat, l.lng), v: Geo.GEO_VERSION }; }
    catch (e) { geo = { ...l.geo, v: Geo.GEO_VERSION, errors: [...(l.geo.errors || []), 'Signál (ČTÚ): ' + e.message] }; }
  } else try { geo = await Geo.analyze(l.lat, l.lng, l.nearestHint); }
  catch (e) { geo = { status: 'error', v: Geo.GEO_VERSION, errors: [e.message] }; }
  try { upsert(await call('update', { id: l.id, patch: { geo } })); }
  catch (e) { toast('Uložení analýzy selhalo: ' + esc(e.message), true); working = false; return; }
  working = false;
  work();
}
// načtení inzerátu z webu (přes proxy) + případné geokódování adresy
async function scrapeListing(url) {
  const d = await Scrape.scrape(url);
  if (!d.lat && (d.address || d.city || d.title)) {
    const g = await Geo.geocode(d.address || d.city || d.title).catch(() => null);
    if (g) Object.assign(d, g, { locPrecision: 'odhad z adresy' });
  }
  delete d.features;
  return d;
}

// ---------- přihlášení (magic link) ----------
function renderAuth() {
  $('#auth').innerHTML = owner
    ? '<span class="who" title="Můžete přidávat a upravovat">Přihlášeno</span>'
    : '<button type="button" id="loginBtn">Přihlásit</button>';
  $('#loginBtn')?.addEventListener('click', () => { const f = $('#loginForm'); f.hidden = !f.hidden; $('#loginSwitch').hidden = f.hidden || !pwLogin; loginMode(pwLogin ? 'pw' : 'mail'); });
}
// heslo (když je v config.php), jinak odkaz e-mailem
let loginBy = 'pw';
function loginMode(m) {
  loginBy = m;
  $('#loginPw').hidden = m !== 'pw'; $('#loginEmail').hidden = m === 'pw';
  $('#loginSwitch').textContent = m === 'pw' ? 'nebo poslat odkaz e-mailem' : 'přihlásit heslem';
  (m === 'pw' ? $('#loginPw') : $('#loginEmail')).focus();
}
$('#loginSwitch').onclick = () => loginMode(loginBy === 'pw' ? 'mail' : 'pw');
$('#loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    if (loginBy === 'pw') { await call('login_pw', { password: $('#loginPw').value }); location.reload(); return; }
    const r = await call('login', { email: $('#loginEmail').value });
    $('#loginForm').hidden = true;
    toast(esc(r.message) + (r.devLink ? `<br><a href="${esc(r.devLink)}">[vývoj] přihlásit</a>` : ''), false, 15000);
  } catch (err) { toast(esc(err.message), true); }
};

// ---------- nastavení vah automatického hodnocení ----------
function openWeights() {
  if (!owner) return;
  const W = { ...score.DEFAULTS, ...(weights || {}) };
  const dlg = $('#weights');
  const rowsHtml = () => score.CRITERIA.map(([k, label, def, pen, mode]) => `
    <label class="wrow ${pen ? 'pen' : ''}"><span>${label}${mode ? ` <em>${mode === 'p' ? 'jen pozemky' : 'domy a chaty'}</em>` : ''}</span><b id="wv_${k}">${pen ? '−' : ''}${W[k]}</b>
      <input type="range" min="0" max="${pen ? 50 : 30}" step="1" value="${W[k]}" data-k="${k}"><small>výchozí ${def}</small></label>`).join('');
  dlg.innerHTML = `<div class="wbox"><h3>Váhy automatického hodnocení</h3>
    <p class="hint">Čím vyšší číslo, tím víc kritérium ovlivní výsledek. Hodnocení se vždy přepočítá na 0–100. Změny vidíte hned v seznamu.</p>
    <div class="wlist">${rowsHtml()}</div>
    <div class="wact"><button class="link" id="wReset">Obnovit výchozí</button><button id="wCancel">Zrušit</button><button class="btn-primary" id="wSave">Uložit</button></div></div>`;
  dlg.hidden = false;
  const before = weights;
  dlg.querySelectorAll('input[type=range]').forEach((inp) => (inp.oninput = () => {
    W[inp.dataset.k] = +inp.value;
    $('#wv_' + inp.dataset.k).textContent = (inp.closest('.pen') ? '−' : '') + inp.value;
    weights = { ...W }; render();
  }));
  $('#wReset').onclick = () => { Object.assign(W, score.DEFAULTS); weights = { ...W }; dlg.querySelector('.wlist').innerHTML = rowsHtml(); openWeightsBind(); render(); };
  const openWeightsBind = () => dlg.querySelectorAll('input[type=range]').forEach((inp) => (inp.oninput = () => {
    W[inp.dataset.k] = +inp.value; $('#wv_' + inp.dataset.k).textContent = (inp.closest('.pen') ? '−' : '') + inp.value; weights = { ...W }; render();
  }));
  $('#wCancel').onclick = () => { weights = before; dlg.hidden = true; render(); };
  $('#wSave').onclick = async () => {
    try { await call('settings', { weights: W }); weights = { ...W }; dlg.hidden = true; render(); toast('Váhy uloženy'); }
    catch (e) { toast(esc(e.message), true); }
  };
  dlg.onclick = (e) => { if (e.target === dlg) $('#wCancel').click(); };
}
$('#weightsBtn').onclick = openWeights;

// ---------- drobnosti rozhraní ----------
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// zmenšený náhled (WebP) místo plné fotky; plná se načte až ve velké galerii
const thumb = (l, path, w) => {
  const m = /^img\/([a-f0-9]{10}\/\d{2}\.(?:jpg|png|webp))$/.exec(path || '');
  return m ? `api.php?a=thumb&f=${m[1]}&w=${w}&v=${l.imgV || 0}` : path || '';
};
// inzerát bez fotky: letecký snímek místa (asi 500 m kolem)
const aerial = (l) => (l.lat ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${l.lng - 0.0035},${l.lat - 0.00225},${l.lng + 0.0035},${l.lat + 0.00225}&bboxSR=4326&imageSR=3857&size=300,300&format=jpg&f=image` : '');
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && !e.target.closest('#map')) e.target.classList.add('broken'); }, true);
// kapky vody jako odměna za uložení nebo pět hvězdiček
function splash(el) {
  if (!el || !motion()) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 12; i++) {
    const d = document.createElement('i'), a = (i / 12) * 2 * Math.PI, far = 34 + Math.random() * 34;
    d.className = 'drop-fx'; d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + r.height / 2 + 'px';
    document.body.append(d);
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far + 26}px) scale(.2)`, opacity: 0 }],
      { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => d.remove();
  }
}
// pásová značka jako na turistickém rozcestníku: barva = typ nemovitosti
const mark = (kind) => `<i class="mark ${kind}" aria-hidden="true"></i>`;

// ---------- přehrady ----------
let dams = [];
const damLayer = L.layerGroup();
const damDist = () => +state.f.damDist || 2000;
// přehrada, o kterou teď jde: vybraná, jinak nejbližší
const damOf = (l) => (state.f.dam && state.f.dam !== 'any' ? l.dams?.find((d) => d.id === state.f.dam) : l.dams?.[0]);
const fmtShore = (m) => (m < 15 ? 'přímo u vody' : fmtDist(m));
async function loadDams() {
  dams = await fetch('api.php?a=dams').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  // bez dat o přehradách filtr schovat a vypnout, jinak by skryl všechny nemovitosti
  $('.dams').hidden = !dams.length;
  if (!dams.length) state.f.dam = '';
  listings.forEach(prepare);
}
function drawDamStrip() {
  if (!dams.length) return;
  const pool = listings.filter((l) => passes(l, 'dam')), n = {};
  let any = 0;
  for (const l of pool) {
    const near = (l.dams || []).filter((d) => d.dist <= damDist());
    if (near.length) any++;
    for (const d of near) n[d.id] = (n[d.id] || 0) + 1;
  }
  const sel = state.f.dam || '', max = Math.max(1, ...Object.values(n));
  const level = (k) => (k ? 0.25 + (0.75 * k) / max : 0); // výška hladiny = kolik nemovitostí je u břehu
  const show = dams.filter((d) => n[d.id] || d.id === sel).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0));
  const btn = (d) => `<button type="button" class="dam" data-dam="${d.id}" aria-pressed="${d.id === sel}" style="--level:${level(n[d.id])}">
      <svg viewBox="0 0 64 64" aria-hidden="true"><mask id="c_${d.id}" maskUnits="userSpaceOnUse" x="-4" y="-4" width="72" height="72"><path class="cut" d="${Dams.shape(d)}"/></mask><path class="bed" d="${Dams.shape(d)}"/>
        <g mask="url(#c_${d.id})"><g class="level"><path class="wave" d="M-64 0q8-5 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0V70H-64Z"/></g></g></svg>
      <b>${esc(d.name)}</b><span>${n[d.id] || 0}</span></button>`;
  const key = JSON.stringify([sel, show.map((d) => [d.id, n[d.id]]), any]);
  if (drawDamStrip.key === key) return;
  drawDamStrip.key = key;
  const box = $('#damStrip'), x = box.scrollLeft, rest = dams.filter((d) => !show.includes(d)).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  // stejné prvky nechat na místě, aby se hladina plynule přelila a nezačínala od nuly
  if (box.dataset.ids === show.map((d) => d.id).join()) {
    box.querySelectorAll('[data-dam]').forEach((b) => {
      const id = b.dataset.dam;
      b.setAttribute('aria-pressed', id === sel);
      if (id === 'any') b.querySelector('span').textContent = any;
      else { b.style.setProperty('--level', level(n[id])); b.querySelector('span').textContent = n[id] || 0; }
    });
  } else {
    box.innerHTML = `<button type="button" class="dam all" data-dam="any" aria-pressed="${sel === 'any'}"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="waves" d="M8 22q8-7 16 0t16 0 16 0M8 34q8-7 16 0t16 0 16 0M8 46q8-7 16 0t16 0 16 0"/></svg><b>Kterákoli</b><span>${any}</span></button>`
      + show.map(btn).join('')
      + `<label class="dam more-dams"><b>Další přehrady</b><select id="damMore" aria-label="Vybrat jinou přehradu"><option value="">vybrat…</option>${rest.map((d) => `<option value="${d.id}">${esc(d.name)} (${esc(d.river)})</option>`).join('')}</select></label>`;
    box.dataset.ids = show.map((d) => d.id).join();
    box.scrollLeft = x;
  }
  const d = dams.find((q) => q.id === sel), info = $('#damInfo');
  info.hidden = !d;
  if (d) info.innerHTML = `<b>${esc(d.name)}</b> ${esc(d.river)}, ${d.ha.toLocaleString('cs')} ha. ${d.drink ? '<strong>Zdroj pitné vody, koupání bývá zakázané.</strong>' : ''}
    <button type="button" class="link" data-dam="${d.id}">Zrušit výběr</button>`;
}
function pickDam(id) {
  state.f.dam = state.f.dam === id ? '' : id;
  render(false);
  document.querySelector('.dam[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: motion() ? 'smooth' : 'auto' });
  const d = dams.find((q) => q.id === state.f.dam);
  if (d) { closeDetail(); const b = Dams.box(d); map.flyToBounds([[b[0], b[1]], [b[2], b[3]]], { padding: [50, 50], maxZoom: 13, duration: motion() ? 0.9 : 0 }); }
}
$('.dams').addEventListener('click', (e) => { const id = e.target.closest('button[data-dam]')?.dataset.dam; if (id) pickDam(id); });
$('.dams').addEventListener('change', (e) => { if (e.target.id === 'damMore' && e.target.value) pickDam(e.target.value); });
$('#damStrip').addEventListener('wheel', (e) => { // kolečko myši posouvá pás do stran
  const b = e.currentTarget;
  if (e.deltaX || b.scrollWidth <= b.clientWidth) return;
  const max = b.scrollWidth - b.clientWidth, to = b.scrollLeft + e.deltaY;
  if ((e.deltaY > 0 && b.scrollLeft < max - 1) || (e.deltaY < 0 && b.scrollLeft > 0)) { e.preventDefault(); b.scrollLeft = to; }
}, { passive: false });
// na mapě: vybraná přehrada a pás kolem břehu v nastavené vzdálenosti
function drawDams() {
  damLayer.clearLayers();
  const sel = state.f.dam;
  if (!sel) return map.removeLayer(damLayer);
  damLayer.addTo(map);
  const px = damDist() / ((40075016.7 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** (map.getZoom() + 8));
  for (const d of dams) {
    if (sel === 'any' ? !listings.some((l) => l.dams?.some((x) => x.id === d.id && x.dist <= damDist())) : d.id !== sel) continue;
    // ponytail: pás je jen tlustý obrys břehu; při velkém přiblížení by zakryl celou mapu, tak se nekreslí
    if (px < 420) L.polygon(d.rings, { className: 'dam-reach', weight: px * 2, fill: true, interactive: false }).addTo(damLayer);
    L.polygon(d.rings, { className: 'dam-water', weight: 2, interactive: false }).addTo(damLayer);
  }
}
map.on('zoomend', drawDams);

// ---------- filtry ----------
const F = ['q', 'deal', 'price', 'land', 'water', 'river', 'train', 'bus', 'praha', 'pub', 'shop', 'sig', 'score', 'rating'];
const C = ['noflood', 'ownLand', 'garage', 'ownWater', 'electricity', 'hideRejected'];
function fillFilters() {
  F.forEach((k) => ($('#f_' + k).value = state.f[k] ?? ''));
  C.forEach((k) => ($('#f_' + k).checked = !!state.f[k]));
  $('#f_damDist').value = damDist();
  $('#sort').value = state.sort;
}
function resetFilters() { state.f = { hideRejected: true, kind: state.f.kind, damDist: state.f.damDist }; fillFilters(); render(false); }
function initFilters() {
  $('#kinds').onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    state.f.kind = k; render(false);
  };
  F.forEach((k) => ($('#f_' + k).oninput = (e) => { state.f[k] = e.target.value; render(false); }));
  C.forEach((k) => ($('#f_' + k).onchange = (e) => { state.f[k] = e.target.checked; render(false); }));
  $('#f_damDist').onchange = (e) => { state.f.damDist = +e.target.value; if (!state.f.dam) state.f.dam = 'any'; render(false); };
  $('#sort').onchange = () => { state.sort = $('#sort').value; render(false); };
  $('#filterBtn').onclick = () => { const p = $('#filters'); p.hidden = !p.hidden; $('#filterBtn').setAttribute('aria-expanded', !p.hidden); };
  $('#active').onclick = (e) => {
    const k = e.target.closest('[data-off]')?.dataset.off; if (!k) return;
    if (k === 'all') return resetFilters();
    state.f[k] = ''; fillFilters(); render(false);
  };
  fillFilters();
}
function syncFilters() {
  const base = listings.filter((l) => passes(l, 'kind'));
  $('#kinds').innerHTML = KINDS.map(([k, label]) => {
    const n = k === 'all' ? base.length : base.filter((l) => kindOf(l) === k).length;
    return (listings.some((l) => k === 'all' || kindOf(l) === k) || k === state.f.kind) ? `<button type="button" aria-pressed="${k === state.f.kind}" data-k="${k}">${k === 'all' ? '' : mark(k)}${label}<small>${n}</small></button>` : '';
  }).join('');
  // zapnuté filtry jako štítky, které jde jedním klikem zrušit
  const chips = [];
  if (state.f.dam) chips.push(['dam', `${state.f.dam === 'any' ? 'u přehrady' : dams.find((d) => d.id === state.f.dam)?.name || 'přehrada'} do ${fmtDist(damDist())}`]);
  for (const k of F) if (state.f[k]) {
    const el = $('#f_' + k), label = el.closest('label')?.firstChild.textContent.trim();
    chips.push([k, k === 'q' ? `„${state.f.q}“` : k === 'deal' ? el.selectedOptions[0].text : `${label} ${el.selectedOptions ? el.selectedOptions[0]?.text : el.value}`]);
  }
  for (const k of C) if (k !== 'hideRejected' && state.f[k]) chips.push([k, $('#f_' + k).parentElement.textContent.trim()]);
  $('#active').innerHTML = chips.map(([k, t]) => `<button type="button" data-off="${k}" title="Zrušit filtr">${esc(t)}<span aria-hidden="true">×</span></button>`).join('')
    + (chips.length > 1 ? '<button type="button" class="link" data-off="all">Zrušit vše</button>' : '');
  $('#filterCount').textContent = chips.filter(([k]) => k !== 'dam' && k !== 'q').length || '';
}
const NO = ['není', 'jen pod stavbou'];
const yes = (v) => v === true || (typeof v === 'string' && !NO.includes(v));
// skip: vynechat jeden filtr (počty u typů a přehrad ukazují, co by se našlo po přepnutí)
function passes(l, skip) {
  const f = state.f, g = l.geo || {}, ft = l.features || {};
  if (f.hideRejected && l.status === 'zamítnutý') return false;
  if (skip !== 'kind' && f.kind !== 'all' && kindOf(l) !== f.kind) return false;
  if (skip !== 'dam' && f.dam && !(damOf(l)?.dist <= damDist())) return false;
  if (f.deal && (isRent(l) ? 'pronájem' : 'prodej') !== f.deal) return false;
  if (f.q && !(l.hay ||= norm(`${l.title} ${l.address} ${l.city} ${l.description} ${l.note} ${l.ai?.summary || ''} ${(l.dams || []).filter((d) => d.dist < 3000).map((d) => d.name).join(' ')}`)).includes(norm(f.q))) return false;
  if (f.price && l.price && !isRent(l) && l.price > f.price * 1e6) return false;
  if (f.land && !(l.landArea >= +f.land)) return false;
  if (f.water && !(g.water?.nearest?.dist <= +f.water)) return false;
  if (f.river && !(g.water?.river?.dist <= +f.river)) return false;
  if (f.train && !(g.train?.dist <= +f.train)) return false;
  if (f.bus && !(g.bus?.dist <= +f.bus)) return false;
  if (f.praha && !(g.drive?.praha?.min <= +f.praha)) return false;
  if (f.pub && !(pubMin(g, 'praha') <= +f.pub)) return false;
  if (f.shop && !(g.shops?.[0]?.dist <= +f.shop)) return false;
  if (f.sig && !(bestSignal(g) >= +f.sig)) return false;
  if (f.rating && !(l.rating >= +f.rating)) return false;
  if (f.score && !(sc(l).total >= +f.score)) return false;
  if (f.noflood && g.flood?.inside?.length) return false;
  for (const k of ['ownLand', 'garage', 'ownWater', 'electricity']) if (f[k] && !yes(ft[k])) return false;
  return true;
}
const INF = 1e12;
const SORTS = {
  score: (a, b) => sc(b).total - sc(a).total,
  rating: (a, b) => (b.rating || 0) - (a.rating || 0) || b.addedAt.localeCompare(a.addedAt),
  added: (a, b) => b.addedAt.localeCompare(a.addedAt),
  ai: (a, b) => (b.ai?.score ?? -1) - (a.ai?.score ?? -1) || sc(b).total - sc(a).total,
  priceAsc: (a, b) => (a.price || INF) - (b.price || INF),
  priceDesc: (a, b) => (b.price || 0) - (a.price || 0),
  dam: (a, b) => (damOf(a)?.dist ?? INF) - (damOf(b)?.dist ?? INF),
  water: (a, b) => (a.geo?.water?.nearest?.dist ?? INF) - (b.geo?.water?.nearest?.dist ?? INF),
  praha: (a, b) => (a.geo?.drive?.praha?.min ?? INF) - (b.geo?.drive?.praha?.min ?? INF),
  prahaPub: (a, b) => Math.min(pubMin(a.geo || {}, 'praha'), INF) - Math.min(pubMin(b.geo || {}, 'praha'), INF),
  shop: (a, b) => (a.geo?.shops?.[0]?.dist ?? INF) - (b.geo?.shops?.[0]?.dist ?? INF),
  train: (a, b) => (a.geo?.train?.dist ?? INF) - (b.geo?.train?.dist ?? INF),
  land: (a, b) => (b.landArea || 0) - (a.landArea || 0),
};

// ---------- seznam + značky ----------
// vlevo čtyři stejné sloupce u každé karty (dají se porovnat pohledem), upozornění zvlášť pod nimi
function cardMetrics(l) {
  const g = l.geo || {};
  if (g.status === 'pending' && !g.updatedAt) return '<div class="warns"><span class="w"><span class="spin"></span> analyzuji okolí…</span></div>';
  if (g.status === 'nopos') return '<div class="warns"><span class="w bad">chybí poloha, zadejte ji v detailu</span></div>';
  const cell = (icon, v, title) => `<span title="${esc(title)}">${icon}${v}</span>`;
  const w = g.water?.nearest, pub = pubMin(g, 'praha');
  return `<div class="cols">
    ${cell(ICON.water, w ? fmtDist(w.dist) : '–', w ? `Voda: ${w.kind} ${w.name || ''}` : 'Voda do 3 km nenalezena')}
    ${cell(ICON.train, g.train ? fmtDist(g.train.dist) : '–', g.train ? `Vlak: ${g.train.name}` : 'Vlak do 10 km nenalezen')}
    ${cell(ICON.car, g.drive?.praha ? `${g.drive.praha.min} min` : '–', 'Praha autem')}
    ${cell(ICON.bus, pub < Infinity ? `${pub} min` : '–', 'Praha veřejnou dopravou')}</div>`;
}
function warnings(l) {
  const g = l.geo || {}, f = l.features || {}, out = [], land = f.type === 'Pozemek';
  if (g.flood?.inside?.length) out.push(['bad', `záplavové území ${g.flood.inside.at(-1)}`]);
  else if (g.flood?.near200?.length) out.push(['meh', 'záplavy do 200 m']);
  if (!land && f.ownLand === false) out.push(['bad', 'bez vlastního pozemku']);
  if (!land && f.ownLand === 'jen pod stavbou') out.push(['meh', 'pozemek jen pod stavbou']);
  if (g.signal && bestSignal(g) < 2) out.push(['meh', 'špatný signál']);
  const z = land && score.ZONING[l.land?.zoning];
  if (z) out.push([l.land.zoning === 'ne' ? 'bad' : l.land.zoning === 'omezeně' ? 'meh' : 'ok', z[0]]);
  if (land && l.land?.view === 'výhled') out.push(['ok', 'výhled na vodu']);
  return out.length ? `<div class="warns">${out.map(([c, t]) => `<span class="w ${c}">${esc(t)}</span>`).join('')}</div>` : '';
}
// ---------- automatické hodnocení ----------
const scoreCls = (t) => (t >= 70 ? 'hi' : t >= 50 ? 'mid' : 'lo');
function scoreBadge(l) {
  const r = sc(l);
  return r.pending ? '<span class="score pend" title="Počítám okolí…">…</span>' : `<span class="score ${scoreCls(r.total)}" data-score="${l.id}">${r.total}</span>`;
}
const fmtPts = (r) => (r.pts == null ? '?' : (r.pts > 0 ? '+' : r.pts < 0 ? '−' : '') + String(Math.abs(r.pts)).replace('.', ','));
function scoreRows(res) {
  return `<div class="score-tab">${res.rows.map((r) => `<div class="${r.pts == null ? 'unk' : r.pts < 0 ? 'neg' : r.pts === 0 && r.max ? 'zero' : 'pos'}">
    <span>${esc(r.label)}</span><span>${esc(r.value ?? 'neznámé')}</span><b>${fmtPts(r)}${r.max ? `<small>/${r.max}</small>` : ''}</b></div>`).join('')}</div>
    ${res.unknown ? `<div class="hint">${res.unknown}× údaj chybí, počítá se za 0 bodů. Doplníte ho v detailu kliknutím na vybavení.</div>` : ''}`;
}
const pop = $('#scorePop');
if (matchMedia('(hover: hover)').matches) document.addEventListener('mouseover', (e) => {
  const b = e.target.closest('[data-score]');
  if (!b) return (pop.hidden = true);
  const l = listings.find((x) => x.id === b.dataset.score), res = sc(l), r = b.getBoundingClientRect();
  pop.innerHTML = `<div class="sp-head"><span class="score ${scoreCls(res.total)}">${res.total}</span><b>Proč tolik bodů ze 100</b></div>${scoreRows(res)}`;
  pop.hidden = false;
  pop.style.left = Math.min(r.right + 10, innerWidth - pop.offsetWidth - 10) + 'px';
  pop.style.top = Math.max(10, Math.min(r.top, innerHeight - pop.offsetHeight - 10)) + 'px';
});

const cards = new Map(), pins = new Map(); // id → vykreslený prvek; mění se jen to, co se opravdu změnilo
function cardHtml(l) {
  const kind = kindOf(l), d = damOf(l), img = l.imagesLocal?.[0] ? thumb(l, l.imagesLocal[0], 400) : aerial(l);
  return `<div class="thumb">${img ? `<img src="${esc(img)}" width="150" height="150" loading="lazy" decoding="async" alt="">` : ''}
      <span class="type">${mark(kind)}${esc(l.features?.type || '')}${isRent(l) ? ', nájem' : ''}</span>${scoreBadge(l)}</div>
    <div class="info">
      <div class="price">${fmtListPrice(l)}${l.rating ? `<span class="stars" aria-label="${l.rating} z 5 hvězdiček">${'★'.repeat(l.rating)}</span>` : ''}</div>
      <h3><button type="button" class="open">${esc(l.title)}</button></h3>
      <div class="place">${esc((l.address || l.city || '').replace(/_/g, ' '))}</div>
      ${d && d.dist <= 5000 ? `<div class="at-dam">${ICON.dam}<b>${esc(d.name)}</b> ${fmtShore(d.dist)}</div>` : ''}
      ${cardMetrics(l)}${warnings(l)}
      ${l.ai?.score != null ? `<div class="aiscore" title="${esc(l.ai.verdict)}">AI ${l.ai.score}/10 <span>${esc(l.ai.verdict)}</span></div>` : l.aiQueued ? '<div class="aiscore">AI <span>čeká na pondělní rozbor</span></div>' : ''}
    </div>
    <button type="button" class="del owner-only" data-del="${l.id}" title="Smazat ze seznamu" aria-label="Smazat ze seznamu">${ICON.trash}</button>`;
}
function renderList(vis) {
  const box = $('#list'), side = $('#sidebar').getBoundingClientRect();
  const seen = (r) => r.bottom > side.top && r.top < side.bottom && r.height;
  const before = new Map();
  if (motion()) for (const el of box.children) { const r = el.getBoundingClientRect(); if (el.dataset.id && seen(r)) before.set(el.dataset.id, r.top); }
  const els = vis.map((l) => {
    let c = cards.get(l.id);
    if (!c) { c = { el: document.createElement('article') }; c.el.dataset.id = l.id; cards.set(l.id, c); }
    const html = cardHtml(l);
    if (c.html !== html) { c.el.innerHTML = html; c.html = html; }
    c.el.className = `card${l.id === selectedId ? ' sel' : ''}${l.status === 'zamítnutý' ? ' rejected' : ''}`;
    return c.el;
  });
  if (!els.length) {
    const d = dams.find((x) => x.id === state.f.dam);
    box.innerHTML = listings.length
      ? `<div class="empty"><b>${d ? `U přehrady ${esc(d.name)} do ${fmtDist(damDist())} nic uloženého není` : 'Filtrům nic neodpovídá'}</b><p>${d ? 'Zvětšete vzdálenost od břehu, nebo přidejte inzerát odtud.' : 'Zkuste některý filtr uvolnit.'}</p><button type="button" class="btn-primary" id="emptyReset">Zrušit filtry</button></div>`
      : '<div class="empty"><b>Zatím žádné nemovitosti</b><p>Vložte nahoře odkaz na inzerát ze Sreality, Bezrealitek, Realinga nebo jiného webu. Aplikace načte údaje a fotky a spočítá vzdálenost k vodě, vlaku a do Prahy.</p></div>';
    $('#emptyReset')?.addEventListener('click', resetFilters);
    return;
  }
  if (els.length === box.children.length && els.every((e, i) => e === box.children[i])) return;
  const first = !box.querySelector('.card');
  box.replaceChildren(...els);
  if (!motion()) return;
  // karty se na nové místo přesunou, nové vyplavou
  const rects = els.map((el) => el.getBoundingClientRect());
  let k = 0;
  els.forEach((el, i) => {
    if (!seen(rects[i])) return;
    const old = before.get(el.dataset.id);
    if (old == null) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: first ? k++ * 45 : 0, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    else if (Math.abs(old - rects[i].top) > 1) el.animate([{ transform: `translateY(${old - rects[i].top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
  });
}
function renderPins(vis) {
  const keep = new Set(vis.filter((l) => l.lat).map((l) => l.id));
  for (const [id, p] of pins) if (!keep.has(id)) { p.m.remove(); pins.delete(id); }
  let k = 0;
  for (const l of vis) {
    if (!l.lat) continue;
    const sel = l.id === selectedId;
    const cls = [l.rating >= 4 ? 'fav' : '', l.status === 'prohlídka' ? 'view' : '', l.status === 'zamítnutý' ? 'rejected' : '', l.geo?.flood?.inside?.length ? 'flood' : '', sel ? 'sel' : ''].join(' ');
    const inner = `${mark(kindOf(l))}<span>${l.rating >= 4 ? '★ ' : ''}${fmtPinPrice(l)}</span>`, html = cls + inner, pos = `${l.lat},${l.lng}`;
    let p = pins.get(l.id);
    if (p && p.pos !== pos) { p.m.remove(); pins.delete(l.id); p = null; }
    if (!p) {
      const m = L.marker([l.lat, l.lng], { icon: L.divIcon({ className: '', html: `<div class="pin ${cls}" style="animation-delay:${Math.min(k++ * 12, 500)}ms">${inner}</div>`, iconSize: [0, 0] }), alt: l.title })
        .on('click', () => select(l.id)).on('mouseover', () => hoverCard(l.id, true)).on('mouseout', () => hoverCard(l.id, false)).addTo(markersLayer);
      m.bindTooltip(esc(l.title), { direction: 'top', offset: [0, -30] });
      pins.set(l.id, (p = { m, html, pos }));
    } else if (p.html !== html) {
      const el = p.m.getElement()?.firstElementChild;
      if (el) { el.className = `pin still ${cls}`; el.innerHTML = inner; }
      p.html = html;
    }
    p.m.setZIndexOffset(sel ? 1000 : (l.rating || 0) * 10);
  }
}
const pinSize = () => $('#map').classList.toggle('far', map.getZoom() < 10); // z dálky jen barevné značky, ceny až zblízka
map.on('zoomend', pinSize);
function render(detail = true) {
  scores = new WeakMap();
  syncFilters(); persist(); drawDamStrip(); drawDams();
  const vis = listings.filter((l) => passes(l)).sort(SORTS[state.sort] || SORTS.rating);
  $('#count').textContent = listings.length ? `${vis.length} z ${listings.length}` : '';
  renderList(vis);
  renderPins(vis);
  if (selectedId && detail) { renderDetail(); drawContext(); }
}
$('#list').onclick = (e) => {
  const del = e.target.closest('[data-del]');
  if (del) return removeListing(listings.find((x) => x.id === del.dataset.del));
  const c = e.target.closest('.card'); if (c) select(c.dataset.id, true);
};
// najetí myší na kartu → zvýraznit značku na mapě (a naopak)
let hovered = null;
function hoverMarker(id, on) {
  const m = pins.get(id)?.m, el = m?.getElement()?.firstElementChild;
  if (!el) return;
  el.classList.toggle('hover', on);
  m.setZIndexOffset(on ? 5000 : id === selectedId ? 1000 : 0);
}
function hoverCard(id, on) { cards.get(id)?.el.classList.toggle('hover', on); }
$('#list').addEventListener('mouseover', (e) => {
  const id = e.target.closest('.card')?.dataset.id || null;
  if (id === hovered) return;
  if (hovered) hoverMarker(hovered, false);
  hovered = id;
  if (id) hoverMarker(id, true);
});
$('#list').addEventListener('mouseleave', () => { if (hovered) hoverMarker(hovered, false); hovered = null; });
async function removeListing(l) {
  if (!owner || !l || !confirm(`Smazat „${l.title}“ ze seznamu včetně stažených fotek?`)) return;
  try { await call('delete', { id: l.id }); } catch (e) { return toast(esc(e.message), true); }
  listings = listings.filter((x) => x.id !== l.id);
  cards.delete(l.id);
  if (selectedId === l.id) closeDetail();
  render();
  toast('Smazáno');
}

// ---------- výběr: kontext na mapě ----------
const narrow = () => innerWidth <= 900;
function select(id, fly = false) {
  const prev = selectedId;
  selectedId = id;
  if (listings.some((l) => l.id === id && passes(l))) for (const x of [prev, id]) { // výběr mění jen dvě karty, ne celý seznam
    cards.get(x)?.el.classList.toggle('sel', x === id);
    pins.get(x)?.m.getElement()?.firstElementChild?.classList.toggle('sel', x === id);
    pins.get(x)?.m.setZIndexOffset(x === id ? 1000 : 0);
  }
  renderDetail(); drawContext();
  const l = listings.find((x) => x.id === id);
  if (fly && l?.lat) {
    // posunout střed doleva, aby nemovitost nebyla schovaná pod panelem detailu
    const z = Math.max(map.getZoom(), 14), panel = narrow() ? 0 : $('#detail').offsetWidth || 0;
    const c = map.unproject(map.project([l.lat, l.lng], z).add([panel / 2, 0]), z);
    if (motion()) map.flyTo(c, z, { duration: 0.8 }); else map.setView(c, z);
  }
  if (!fly) cards.get(id)?.el.scrollIntoView({ block: 'nearest', behavior: motion() ? 'smooth' : 'auto' });
}
function closeDetail() {
  const id = selectedId;
  selectedId = null;
  $('#detail').hidden = true; $('#mapWrap').classList.remove('has-detail'); contextLayer.clearLayers();
  cards.get(id)?.el.classList.remove('sel');
  pins.get(id)?.m.getElement()?.firstElementChild?.classList.remove('sel');
}
function poiIcon(kind) { return L.divIcon({ className: '', html: `<div class="poi ${kind}">${ICON[kind === 'shop' ? 'cart' : kind]}</div>`, iconSize: [0, 0] }); }
// obrysy vod kolem vybrané nemovitosti se stahují až teď (v seznamu by tvořily 90 % dat)
const waterCache = new Map();
async function drawWater(l) {
  const key = l.id + (l.geo?.updatedAt || '');
  if (!waterCache.has(key)) waterCache.set(key, call('water&id=' + l.id).catch(() => { waterCache.delete(key); return []; }));
  const token = (drawWater.t = {}), feats = await waterCache.get(key);
  if (token !== drawWater.t || selectedId !== l.id) return;
  for (const w of feats) {
    const style = { color: '#1f7a94', weight: w.kind === 'řeka' ? 5 : w.kind === 'potok' ? 3 : 2, opacity: 0.9, fillColor: '#5fb3c4', fillOpacity: 0.45 };
    (w.area ? L.polygon(w.coords, style) : L.polyline(w.coords, style)).bindTooltip(esc(`${w.kind}${w.name ? ' ' + w.name : ''}`), { sticky: true }).addTo(contextLayer).bringToBack();
  }
}
function drawContext() {
  contextLayer.clearLayers();
  const l = listings.find((x) => x.id === selectedId);
  if (!l?.lat) return;
  const g = l.geo || {}, here = [l.lat, l.lng];
  if (g.updatedAt) drawWater(l);
  [500, 1000].forEach((r) => L.circle(here, { radius: r, color: '#0d3b4c', weight: 1, opacity: 0.4, fill: false, dashArray: '4 6', interactive: false }).addTo(contextLayer));
  const line = (to, kind, text) => {
    if (!to) return;
    L.polyline([here, to], { className: 'ctx ' + kind, weight: 2.5, dashArray: '6 6', interactive: false }).addTo(contextLayer);
    // popisek patří k cíli a míří od nemovitosti pryč, aby se štítky blízkých míst nekryly s cenou
    L.tooltip({ permanent: true, direction: to[1] < l.lng ? 'left' : 'right', offset: [to[1] < l.lng ? -12 : 12, { train: 16, bus: -16 }[kind] || 0], className: 'dist-label ' + kind }).setLatLng(to).setContent(text).addTo(contextLayer);
  };
  const w = g.water?.nearest, r = g.water?.river, d = damOf(l);
  if (w?.at) line(w.at, 'water', `${esc(w.name || w.kind)} ${fmtDist(w.dist)}`);
  if (r?.at && r.dist !== w?.dist) line(r.at, 'water', `${esc(r.name || 'řeka')} ${fmtDist(r.dist)}`);
  if (d && d.dist > 15 && d.dist <= 5000 && Math.abs(d.dist - (w?.dist ?? -99)) > 40 && Math.abs(d.dist - (r?.dist ?? -99)) > 40) line(d.at, 'water', `${esc(d.name)} ${fmtDist(d.dist)}`);
  if (g.train) { line([g.train.lat, g.train.lng], 'train', `vlak ${fmtDist(g.train.dist)}`); L.marker([g.train.lat, g.train.lng], { icon: poiIcon('train') }).bindTooltip(esc(g.train.name)).addTo(contextLayer); }
  (g.trainStations || []).slice(1).forEach((s) => L.marker([s.lat, s.lng], { icon: poiIcon('train'), opacity: 0.7 }).bindTooltip(`${esc(s.name)}, ${fmtDist(s.dist)}`).addTo(contextLayer));
  (g.shops || []).forEach((s) => L.marker([s.lat, s.lng], { icon: poiIcon('shop') }).bindTooltip(`${esc(s.name)}, ${fmtDist(s.dist)}${s.carMin ? `, ${s.carMin} min autem` : ''}`).addTo(contextLayer));
  if (g.bus) { line([g.bus.lat, g.bus.lng], 'bus', `bus ${fmtDist(g.bus.dist)}`); L.marker([g.bus.lat, g.bus.lng], { icon: poiIcon('bus') }).bindTooltip(esc(g.bus.name)).addTo(contextLayer); }
}

// ---------- detail ----------
function tripsHtml(g, pending) {
  if (!g.drive && !g.transit) return `<div class="hint">${pending ? '<span class="spin"></span> počítám spojení…' : 'Nezjištěno'}</div>`;
  const cell = (k, mode) => {
    if (mode === 'car') { const d = g.drive?.[k]; return d ? `<b>${fmtMin(d.min)}</b><small>${d.km} km po silnici</small>` : '–'; }
    const t = g.transit?.[k]?.[mode];
    if (!t) return `<b class="na">–</b><small>${pending ? '<span class="spin"></span>' : 'spojení nenalezeno'}</small>`;
    const acc = t.access ? ` · +${t.access.min} min ${t.access.mode} na zastávku` : '';
    return `<b>${fmtMin(t.total)}</b><small title="odjezd ${t.depart}">${esc(t.lines.join(' → '))}${t.from ? ` · ze st. ${esc(t.from)}` : ''}${acc}${t.transfers ? ` · ${t.transfers}× přestup` : ''}</small>`;
  };
  const row = (mode, icon, label) => `<tr><th>${icon} ${label}</th><td>${cell('praha', mode)}</td><td>${cell('plzen', mode)}</td></tr>`;
  return `<table class="trips"><thead><tr><th></th><th>Praha centrum</th><th>Plzeň centrum</th></tr></thead><tbody>
    ${row('car', ICON.car, 'Autem')}${row('train', ICON.train, 'Vlakem')}${row('bus', ICON.bus, 'Autobusem')}</tbody></table>
    <div class="hint">Veřejná doprava = nejrychlejší spojení ve všední den kolem 7:00 (jízdní řády Transitous), vč. cesty na zastávku. Auto bez kolon.</div>`;
}
function signalHtml(g, pending) {
  if (!g.signal) return `<div class="hint">${pending ? '<span class="spin"></span> zjišťuji…' : 'Nezjištěno'}</div>`;
  const cell = (v) => `<td class="sq sq${v}">${v ? score.SIGNAL[v] : '–'}</td>`;
  return `<table class="trips sigtab"><thead><tr><th></th><th>4G (LTE)</th><th>5G</th></tr></thead><tbody>
    ${Object.entries(Geo.OPERATORS).map(([k, [, n]]) => `<tr><th>${n}</th>${cell(g.signal[k]?.['4g'] || 0)}${cell(g.signal[k]?.['5g'] || 0)}</tr>`).join('')}</tbody></table>
    <div class="hint">Výpočet ČTÚ z parametrů vysílačů, pro venkovní prostředí; uvnitř domu bývá slabší. Na mapě: vrstvy „Signál …“.</div>`;
}
function tile(cls, icon, k, v, s) { return `<div class="tile ${cls}"><div class="k">${icon || ''} ${k}</div><div class="v">${v}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}</div>`; }
const FEATS = [['ownLand', 'Vlastní pozemek'], ['garage', 'Garáž'], ['parking', 'Parkování'], ['water', 'Voda'], ['ownWater', 'Vlastní zdroj vody'], ['electricity', 'Elektřina'], ['sewer', 'Odpad'], ['gas', 'Plyn'], ['heating', 'Vytápění'], ['cellar', 'Sklep']];
function featHtml(l) {
  const ov = l.featureOverrides || {}, tag = owner ? 'button type="button"' : 'div';
  return FEATS.map(([k, label]) => {
    const v = l.features?.[k];
    const cls = yes(v) ? 'yes' : v === false || NO.includes(v) ? 'no' : 'unk';
    const txt = v === true ? 'ano' : v === false ? 'ne' : v == null ? 'neuvedeno' : v;
    return `<${tag} class="feat ${cls} ${k in ov ? 'edited' : ''}" data-k="${k}" ${owner ? 'title="Kliknutím přepnete ano / ne / neuvedeno"' : ''}><span>${label}</span><span>${esc(txt)}</span></${tag.split(' ')[0]}>`;
  }).join('');
}
// body: kruh, co nejvíc pomáhá a co nejvíc sráží; celý rozpis až po rozkliknutí
function scoreHtml(l) {
  const r = sc(l);
  if (r.pending) return '<div class="hint"><span class="spin"></span> Body se spočítají, až bude hotová analýza okolí.</div>';
  const known = r.rows.filter((x) => x.pts != null);
  const plus = known.filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 3);
  const minus = known.map((x) => ({ ...x, lost: x.penalty ? -x.pts : x.max - x.pts })).filter((x) => x.lost >= 2 && !plus.some((y) => y.key === x.key)).sort((a, b) => b.lost - a.lost).slice(0, 3);
  const li = (a) => a.map((x) => `<li><b>${esc(x.label)}</b> ${esc(x.value ?? '')}</li>`).join('');
  return `<div class="score-sum">
      <div class="ring ${scoreCls(r.total)}" style="--p:${r.total}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27"/><circle class="arc" cx="32" cy="32" r="27" pathLength="100"/></svg><b>${r.total}</b><span>ze 100</span></div>
      <div class="why">${plus.length ? `<div class="plus"><h5>Co pomáhá</h5><ul>${li(plus)}</ul></div>` : ''}${minus.length ? `<div class="minus"><h5>Co sráží</h5><ul>${li(minus)}</ul></div>` : ''}</div>
    </div>
    <details class="more-box" data-keep="score"><summary>Celý rozpis bodů</summary>${scoreRows(r)}<button type="button" class="link owner-only" data-weights>Upravit váhy</button></details>`;
}
const gallery = { id: null, i: 0 }, openBoxes = new Set();
function renderDetail() {
  const l = listings.find((x) => x.id === selectedId);
  const el = $('#detail');
  if (!l) { el.hidden = true; return; }
  const same = !el.hidden && el.dataset.id === l.id;
  if (same && document.activeElement?.id === 'd_note') return; // nepřepisovat rozepsanou poznámku
  el.dataset.id = l.id;
  const old = same ? $('.d-scroll', el) : null, scroll = old?.scrollTop || 0, stripX = old ? $('.strip', el)?.scrollLeft || 0 : 0;
  if (gallery.id !== l.id) { gallery.id = l.id; gallery.i = 0; openBoxes.clear(); }
  const g = l.geo || {}, imgs = l.imagesLocal || [];
  if (gallery.i >= imgs.length) gallery.i = 0;
  const pending = g.status === 'pending', wait = '<span class="spin"></span>';
  const fl = g.flood;
  const floodTile = !fl ? tile('wide', ICON.flood, 'Záplavové území', pending ? wait : '?', 'nezjištěno')
    : fl.inside.length ? tile('bad wide', ICON.flood, 'Záplavové území', `Uvnitř: ${fl.inside.join(', ')}`, `${fl.river ? `Tok ${fl.river}. ` : ''}Q5 je voda jednou za 5 let, Q100 stoletá voda.`)
    : fl.near200.length ? tile('warn wide', ICON.flood, 'Záplavové území', `Mimo, ale do 200 m (${fl.near200.join(', ')})`, `${fl.river ? `Tok ${fl.river}. ` : ''}Ověřte výškový rozdíl.`)
    : tile('good wide', ICON.flood, 'Záplavové území', 'Mimo', 'Podle map VÚV T.G.M. (Q5–Q500)');
  const ws = g.water || {}, near = l.dams || [], d = damOf(l) || near[0];
  const damTile = !l.lat || !dams.length ? '' : d ? tile(d.dist <= 5000 ? 'dam-tile wide' : 'wide', ICON.dam, 'Přehrada', `${esc(d.name)} <em>${fmtShore(d.dist)}</em>`,
    `${d.drink ? 'Zdroj pitné vody, koupání bývá zakázané. ' : ''}${near.filter((x) => x.id !== d.id).slice(0, 2).map((x) => `${x.name} ${fmtDist(x.dist)}`).join(', ')}`)
    : tile('wide', ICON.dam, 'Přehrada', 'Žádná do 20 km');
  const transit = `https://www.google.com/maps/dir/?api=1&origin=${l.lat},${l.lng}&destination=${PRAHA}&travelmode=transit`;
  const idos = `https://idos.cz/vlakyautobusy/spojeni/?f=${encodeURIComponent(l.city || '')}&t=${encodeURIComponent('Praha')}`;
  const land = l.features?.type === 'Pozemek', m2 = land ? l.landArea : l.area;
  const perM2 = l.price && m2 && !isRent(l) ? Math.round(l.price / m2).toLocaleString('cs') + ' Kč/m²' : '';

  el.innerHTML = `
    <nav class="d-nav" aria-label="Části detailu">
      ${[['sum', 'Přehled'], ['env', 'Okolí'], ['go', 'Doprava'], ['eq', 'Vybavení'], ['txt', 'Popis']].map(([k, t], i) => `<button type="button" data-go="${k}" class="${i ? '' : 'on'}">${t}</button>`).join('')}
      <button type="button" class="d-close" title="Zavřít (Esc)" aria-label="Zavřít detail">×</button>
    </nav>
    <div class="d-scroll">
    ${imgs.length ? `<div class="gallery">
      <button type="button" class="main" title="Zvětšit"><img alt="Fotka nemovitosti"></button>
      ${imgs.length > 1 ? `<button type="button" class="g-nav prev" aria-label="Předchozí fotka">‹</button><button type="button" class="g-nav next" aria-label="Další fotka">›</button>` : ''}
      <span class="count"></span>
      ${imgs.length > 1 ? `<div class="strip">${imgs.map((s, i) => `<button type="button" data-i="${i}" aria-label="Fotka ${i + 1}"><img src="${esc(thumb(l, s, 160))}" width="72" height="52" loading="lazy" decoding="async" alt=""></button>`).join('')}</div>` : ''}
    </div>` : ''}
    <div class="d-body">
      <section data-sec="sum">
        <div class="d-src">${mark(kindOf(l))}${esc(l.features?.type || '')}${isRent(l) ? ' k pronájmu' : ''}<span>${esc(l.source)}</span></div>
        <h2>${esc(l.title)}</h2>
        <div class="d-place">${esc((l.address || l.city || '').replace(/_/g, ' '))}${l.locPrecision ? ` <span class="prec">(poloha: ${esc(String(l.locPrecision).toLowerCase())})</span>` : ''}</div>
        <div class="d-price">${fmtListPrice(l)}<small>${perM2}</small></div>
        <div class="d-row">
          <div class="rate" role="group" aria-label="Moje hodnocení">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-r="${n}" class="${n <= l.rating ? 'on' : ''}" ${owner ? '' : 'disabled'} aria-label="${n} z 5">★</button>`).join('')}</div>
          <select id="d_status" aria-label="Stav" ${owner ? '' : 'disabled'}>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <a class="btn-primary" href="${esc(l.url)}" target="_blank" rel="noopener">Inzerát ${ICON.ext}</a>
        </div>
        ${scoreHtml(l)}
        ${aiHtml(l)}
      </section>

      <section data-sec="env">
        <h4>Voda a okolí ${pending ? wait : ''}</h4>
        ${g.status === 'nopos' ? '<div class="err">Inzerát neobsahuje polohu. Klikněte dole na „Upravit polohu“ a označte místo v mapě.</div>' : ''}
        <div class="env">
          ${damTile}
          ${tile('water', ICON.water, 'Nejbližší voda', ws.nearest ? fmtDist(ws.nearest.dist) : pending ? wait : '> 3 km', ws.nearest ? `${ws.nearest.kind}${ws.nearest.name ? ' ' + ws.nearest.name : ''}` : '')}
          ${tile('water', ICON.river, 'Řeka, větší voda', ws.river ? fmtDist(ws.river.dist) : pending ? wait : '> 3 km', ws.river ? `${ws.river.name || ws.river.kind}` : ws.named ? `nejbližší pojmenovaná: ${ws.named.name} (${fmtDist(ws.named.dist)})` : '')}
          ${floodTile}
        </div>
        <h4>Nákupy</h4>
        ${g.shops?.length ? `<div class="shops">${g.shops.map((s) => `<div class="shop">${ICON.cart}<b>${esc(s.name)}</b><span>${fmtDist(s.dist)}${s.carMin ? `, ${s.carMin} min autem` : ''}</span></div>`).join('')}</div>` : `<div class="hint">${pending ? wait + ' hledám…' : 'Supermarket do 12 km nenalezen.'}</div>`}
        <h4>Signál mobilu</h4>
        ${signalHtml(g, pending)}
        ${g.errors?.length ? `<div class="err">Část dat se nepodařilo načíst: ${esc(g.errors.join(', '))} <button type="button" class="link owner-only" id="d_regeo">Přepočítat okolí</button></div>` : ''}
      </section>

      <section data-sec="go">
        <h4>Cesta do Prahy a Plzně</h4>
        ${tripsHtml(g, pending)}
        <div class="env">
          ${tile('train', ICON.train, 'Nejbližší vlak', g.train ? fmtDist(g.train.dist) : pending ? wait : '> 10 km', g.train ? `${g.train.name}${g.train.lines?.length ? ', ' + g.train.lines.join(', ') : ''}` : '')}
          ${tile('bus', ICON.bus, 'Nejbližší autobus', g.bus ? fmtDist(g.bus.dist) : pending ? wait : '> 3 km', g.bus ? `${g.bus.name}${g.bus.lines?.length ? ', linky ' + g.bus.lines.join(', ') : ''}${g.busStops500 > 1 ? `, ${g.busStops500} zastávky do 500 m` : ''}` : '')}
        </div>
        ${l.lat ? `<div class="links">
          <a href="${transit}" target="_blank" rel="noopener">${ICON.train} Spojení (Google)</a>
          ${l.city ? `<a href="${idos}" target="_blank" rel="noopener">${ICON.bus} IDOS</a>` : ''}
          <a href="https://mapy.com/zakladni?x=${l.lng}&y=${l.lat}&z=16&source=coor&id=${l.lng}%2C${l.lat}" target="_blank" rel="noopener">${ICON.pin} Mapy.com</a>
          <a href="https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}" target="_blank" rel="noopener">${ICON.pin} Google Maps</a>
        </div>` : ''}
      </section>

      <section data-sec="eq">
        <h4>Pozemek a vybavení</h4>
        ${landHtml(l)}
        <div class="env">
          ${land ? '' : tile('', '', 'Užitná plocha', l.area ? `${l.area.toLocaleString('cs')} m²` : '–')}
          ${tile(land ? 'wide' : '', '', 'Pozemek', l.landArea ? `${l.landArea.toLocaleString('cs')} m²` : '–')}
        </div>
        <div class="feats">${featHtml(l)}</div>
        <div class="hint">Údaje jsou z parametrů a popisu inzerátu.${owner ? ' Kliknutím na řádek je opravíte.' : ''}</div>
      </section>

      <section data-sec="txt">
        ${owner || l.note ? `<h4>Moje poznámka</h4><textarea id="d_note" aria-label="Moje poznámka" ${owner ? '' : 'readonly'} placeholder="Dojmy, otázky na makléře, termín prohlídky…">${esc(l.note)}</textarea>` : ''}
        ${l.description ? `<h4>Popis z inzerátu</h4><div class="desc ${openBoxes.has('desc') ? 'open' : ''}">${esc(l.description)}</div>${openBoxes.has('desc') ? '' : '<button type="button" class="link" id="d_more">Zobrazit celý popis</button>'}` : ''}
        <div class="actions">
          ${l.originalUrl ? `<a href="${esc(l.originalUrl)}" target="_blank" rel="noopener">${ICON.ext} Původní zdroj</a>` : ''}
          <button type="button" id="d_pick" class="owner-only">${ICON.pin} Upravit polohu</button>
          <button type="button" id="d_refresh" class="owner-only">${ICON.refresh} Načíst znovu</button>
          <button type="button" id="d_delete" class="danger owner-only">${ICON.trash} Smazat</button>
        </div>
        <div class="hint">Přidáno ${new Date(l.addedAt).toLocaleDateString('cs')}.${g.updatedAt ? ` Okolí analyzováno ${new Date(g.updatedAt).toLocaleDateString('cs')}.` : ''}${g.waterSource ? ` Voda: ${esc(g.waterSource)}.` : ''}${g.stopsSource ? ` Zastávky: ${esc(g.stopsSource)}.` : ''}</div>
      </section>
    </div></div>`;
  el.hidden = false;
  el.classList.toggle('still', same); // překreslení téže nemovitosti neanimovat
  $('#mapWrap').classList.add('has-detail');
  const box = $('.d-scroll', el);
  box.scrollTop = scroll;

  $('.d-close', el).onclick = closeDetail;
  const secs = [...el.querySelectorAll('[data-sec]')], tabs = [...el.querySelectorAll('[data-go]')];
  tabs.forEach((b) => (b.onclick = () => {
    const s = secs.find((x) => x.dataset.sec === b.dataset.go);
    box.scrollTo({ top: b.dataset.go === 'sum' ? 0 : s.offsetTop - box.offsetTop - 4, behavior: motion() ? 'smooth' : 'auto' });
  }));
  const spy = () => {
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    const cur = end ? secs.at(-1) : secs.filter((s) => s.offsetTop - box.offsetTop <= box.scrollTop + 90).at(-1) || secs[0];
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.go === cur.dataset.sec));
  };
  box.onscroll = spy; spy();
  el.querySelectorAll('details[data-keep]').forEach((x) => {
    x.open = openBoxes.has(x.dataset.keep);
    x.ontoggle = () => (x.open ? openBoxes.add(x.dataset.keep) : openBoxes.delete(x.dataset.keep));
  });
  if (imgs.length) {
    const img = $('.gallery .main img', el), strip = $('.strip', el);
    const show = (i, dir = 0) => {
      gallery.i = (i + imgs.length) % imgs.length;
      const s = imgs[gallery.i];
      img.classList.remove('broken');
      img.style.backgroundImage = `url('${thumb(l, s, gallery.i ? 160 : 400)}')`; // malý náhled už je stažený, velký ho překryje
      img.src = thumb(l, s, 960);
      if (dir && motion()) img.animate([{ transform: `translateX(${dir * 26}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
      $('.gallery .count', el).textContent = `${gallery.i + 1} z ${imgs.length}`;
      strip?.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === gallery.i));
      const t = strip?.children[gallery.i];
      if (t && dir) strip.scrollTo({ left: t.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + 36, behavior: motion() ? 'smooth' : 'auto' });
    };
    show(gallery.i);
    if (strip) {
      strip.scrollLeft = stripX;
      strip.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i, Math.sign(+b.dataset.i - gallery.i)); };
      $('.g-nav.prev', el).onclick = () => show(gallery.i - 1, -1);
      $('.g-nav.next', el).onclick = () => show(gallery.i + 1, 1);
    }
    $('.gallery .main', el).onclick = () => lightbox(imgs.map((s) => `${s}?v=${l.imgV || 0}`), gallery.i);
  }
  $('#d_more')?.addEventListener('click', (e) => { openBoxes.add('desc'); $('.desc', el).classList.add('open'); e.target.remove(); });
  el.querySelector('[data-weights]')?.addEventListener('click', openWeights);
  if (!owner) return; // návštěvník jen prohlíží
  $('#d_ai')?.addEventListener('click', () => toggleAi(l));
  el.querySelectorAll('[data-land]').forEach((s) => (s.onchange = () => patch(l, { land: { ...(l.land || {}), [s.dataset.land]: s.value || null } }, true)));
  el.querySelectorAll('.rate button').forEach((b) => (b.onclick = () => {
    const n = +b.dataset.r;
    if (n === 5 && l.rating !== 5) splash(b);
    patch(l, { rating: n === l.rating ? 0 : n });
  }));
  $('#d_status').onchange = (e) => patch(l, { status: e.target.value });
  $('#d_note').onchange = (e) => patch(l, { note: e.target.value }, true);
  el.querySelectorAll('.feat').forEach((f) => (f.onclick = () => {
    const v = l.features[f.dataset.k];
    const next = yes(v) ? false : v === false || NO.includes(v) ? null : true;
    patch(l, { features: { [f.dataset.k]: next } });
  }));
  $('#d_pick').onclick = () => startPick(l);
  $('#d_regeo')?.addEventListener('click', () => patch(l, { geo: { ...l.geo, status: 'pending' } }, true));
  $('#d_refresh').onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true; b.innerHTML = '<span class="spin"></span> Načítám…';
    try { const d = await scrapeListing(l.url); upsert(await call('update', { id: l.id, patch: { ...d, refreshed: true, geo: { ...l.geo, status: 'pending' } } })); toast('Inzerát aktualizován, okolí se přepočítává'); }
    catch (err) { toast(esc(err.message), true); render(); }
  };
  $('#d_delete').onclick = () => removeListing(l);
}
async function patch(l, body, quiet) {
  try {
    const n = await call('update', { id: l.id, patch: body });
    upsert(n);
    if (!quiet && 'status' in body) toast('Stav uložen', false, 1500);
  } catch (e) { toast(esc(e.message), true); }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && selectedId && $('#lightbox').hidden && $('#sorter').hidden && $('#weights').hidden && !e.target.closest('input, textarea, select')) closeDetail();
});

// ---------- ruční poloha ----------
function startPick(l) {
  pickMode = l.id; document.body.classList.add('picking'); $('#pickHint').hidden = false;
}
function endPick() { pickMode = false; document.body.classList.remove('picking'); $('#pickHint').hidden = true; }
$('#pickCancel').onclick = endPick;
map.on('click', (e) => {
  if (!pickMode) return;
  const l = listings.find((x) => x.id === pickMode);
  endPick();
  if (l) patch(l, { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6), manual: true, geo: { ...l.geo, status: 'pending' } }).then(() => toast('Poloha uložena, přepočítávám okolí…'));
});

// ---------- galerie ----------
function lightbox(imgs, i) {
  const lb = $('#lightbox'), img = $('img', lb);
  const show = () => (img.src = imgs[(i + imgs.length) % imgs.length]);
  show(); lb.hidden = false;
  $('.lb-prev', lb).onclick = () => { i--; show(); };
  $('.lb-next', lb).onclick = () => { i++; show(); };
  $('.lb-close', lb).onclick = () => (lb.hidden = true);
  lb.onclick = (e) => { if (e.target === lb) lb.hidden = true; };
  document.onkeydown = (e) => {
    if (lb.hidden) return;
    if (e.key === 'ArrowLeft') { i--; show(); } else if (e.key === 'ArrowRight') { i++; show(); } else if (e.key === 'Escape') lb.hidden = true;
  };
}

// ---------- přidání ----------
$('#addForm').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('#addBtn'), url = $('#addUrl').value.trim();
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  try {
    const known = listings.find((x) => x.url === url);
    if (known) throw Object.assign(new Error('Tento inzerát už máte uložený'), { id: known.id });
    const l = await call('add', { url, data: await scrapeListing(url) });
    $('#addUrl').value = '';
    upsert(l);
    select(l.id, true);
    toast(l.lat ? 'Inzerát přidán – fotky staženy, analyzuji okolí…' : 'Inzerát přidán, ale chybí poloha – označte ji v mapě');
  } catch (err) {
    toast(esc(err.message), true, 6000);
    if (err.id) select(err.id, true);
  } finally { btn.disabled = false; btn.textContent = 'Přidat'; }
};

// ---------- mapa dostupnosti veřejnou dopravou (Praha / Plzeň / obojí) ----------
const reach = { data: null, layer: L.layerGroup().addTo(map), renderer: L.canvas({ padding: 0.3 }), tip: L.tooltip({ className: 'reach-tip', direction: 'top', offset: [0, -6] }) };
state.reach ||= { on: false, p: 90, z: 90 };
const COL = { p: '#4263eb', z: '#f08c00', b: '#2f9e44' };
function drawReach() {
  reach.layer.clearLayers();
  $('#reach').classList.toggle('on', state.reach.on);
  $('#r_pv').textContent = fmtMin(state.reach.p); $('#r_zv').textContent = fmtMin(state.reach.z);
  const d = reach.data;
  if (!state.reach.on || !d?.cells) return;
  let n = 0;
  for (const [i, j, p, z] of d.cells) {
    const okP = p != null && p <= state.reach.p, okZ = z != null && z <= state.reach.z;
    if (!okP && !okZ) continue;
    const k = okP && okZ ? 'b' : okP ? 'p' : 'z';
    if (k === 'b') n++;
    const s = d.bbox.s + i * d.dlat, w = d.bbox.w + j * d.dlng;
    L.rectangle([[s, w], [s + d.dlat, w + d.dlng]], { renderer: reach.renderer, stroke: false, fillColor: COL[k], fillOpacity: k === 'b' ? 0.5 : 0.28, interactive: false }).addTo(reach.layer);
  }
  $('#r_info').innerHTML = `Sweet spot: <b>${n ? '~' + n + ' km²' : 'žádné místo – povolte delší čas'}</b>. Ráno ve všední den, příjezd 7–8 h, vč. chůze na zastávku do 1,5 km.${d.computedAt ? ` Jízdní řády k ${new Date(d.computedAt).toLocaleDateString('cs')}.` : ''}`;
}
async function loadReach() { // data mají 250 kB, stahují se až po zapnutí mapy spojení
  if (!state.reach.on || reach.data) return;
  const d = await call('reach').catch(() => null);
  if (d?.cells) { reach.data = d; reach.idx = null; drawReach(); }
  const stale = !d?.cells || Date.now() - new Date(d.computedAt) > 14 * 864e5;
  if (stale && owner && !reach.running) computeReachNow();
  else if (!d?.cells) $('#r_info').textContent = 'Mapa dostupnosti zatím nebyla spočítána (spočítá se, až se přihlásí vlastník).';
}
async function computeReachNow() { // jednou za 14 dní, v prohlížeči vlastníka (~1–2 min)
  reach.running = true;
  try {
    const d = await Reach.computeReach((i, n) => { if (!reach.data) $('#r_info').innerHTML = `<span class="spin"></span> Počítám dostupnost z jízdních řádů… ${i}/${n}`; });
    await call('reach', d);
    reach.data = d; reach.idx = null; drawReach();
  } catch (e) { $('#r_info').textContent = 'Výpočet dostupnosti selhal: ' + e.message; }
  reach.running = false;
}
map.on('mousemove', (e) => { // časy pod kurzorem
  const d = reach.data;
  if (!state.reach.on || !d?.cells) return map.closeTooltip(reach.tip);
  const i = Math.floor((e.latlng.lat - d.bbox.s) / d.dlat), j = Math.floor((e.latlng.lng - d.bbox.w) / d.dlng);
  reach.idx ||= new Map(d.cells.map((c) => [c[0] * 1e4 + c[1], c]));
  const c = reach.idx.get(i * 1e4 + j);
  if (!c) return map.closeTooltip(reach.tip);
  reach.tip.setLatLng(e.latlng).setContent(`Praha ${c[2] != null ? fmtMin(c[2]) : '> 2,5 h'} · Plzeň ${c[3] != null ? fmtMin(c[3]) : '> 2,5 h'}`);
  if (!map.hasLayer(reach.tip)) reach.tip.addTo(map);
});
$('#r_on').checked = state.reach.on;
$('#r_p').value = state.reach.p; $('#r_z').value = state.reach.z;
$('#r_on').onchange = (e) => { state.reach.on = e.target.checked; persist(); drawReach(); loadReach(); };
for (const k of ['p', 'z']) $('#r_' + k).oninput = (e) => { state.reach[k] = +e.target.value; persist(); drawReach(); };
drawReach();

// ---------- pozemky: územní plán, výhled, klid ----------
const VIEW = ['výhled', 'u vody', 'do 500 m', 'do 2 km', 'ne'];
function landChips(l) {
  const d = l.land;
  if (l.features?.type !== 'Pozemek' || !d) return '';
  const z = score.ZONING[d.zoning];
  return (z ? `<span class="m zone ${d.zoning === 'ne' ? 'bad' : d.zoning === 'omezeně' ? 'meh' : 'ok'}" title="${esc(d.use || '')}">${esc(z[0])}</span>` : '')
    + (d.view === 'výhled' ? `<span class="m water">${ICON.water} výhled na vodu</span>` : '');
}
function landHtml(l) {
  if (l.features?.type !== 'Pozemek') return '';
  const d = l.land || {}, dis = owner ? '' : 'disabled';
  const opt = (vals, cur, labels) => `<option value="">neznámé</option>` + vals.map((v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(labels ? labels[v] : v)}</option>`).join('');
  const zl = Object.fromEntries(Object.entries(score.ZONING).map(([k, v]) => [k, v[0]]));
  return `<div class="landbox">
    <label>Co jde na pozemku postavit<select data-land="zoning" ${dis}>${opt(Object.keys(score.ZONING), d.zoning, zl)}</select></label>
    <label>Voda<select data-land="view" ${dis}>${opt(VIEW, d.view)}</select></label>
    ${d.use ? `<p><b>Využití:</b> ${esc(d.use)}</p>` : ''}${d.utilities ? `<p><b>Sítě:</b> ${esc(d.utilities)}</p>` : ''}
    ${d.infraNote ? `<p class="warnline"><b>Plány v okolí:</b> ${esc(d.infraNote)}</p>` : ''}
    <div class="hint">Ověřte na stavebním úřadě regulativy územního plánu pro konkrétní parcelu. Mobilheim, který dlouhodobě stojí, je podle stavebního zákona stavba.</div>
  </div>`;
}

// ---------- AI rozbor (Claude) ----------
function aiBlock(a) {
  const li = (arr, cls) => (arr?.length ? `<ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  return `<div class="ai-head"><span class="ai-grade g${Math.round((a.score ?? 0) / 2.5)}">${a.score ?? '?'}<small>/10</small></span><p class="ai-verdict">${esc(a.verdict)}</p></div>
    ${a.summary ? `<p class="ai-sum">${esc(a.summary)}</p>` : ''}
    ${a.redFlags?.length ? `<div class="ai-sec flags"><b>Varování</b>${li(a.redFlags)}</div>` : ''}
    <div class="ai-cols">${a.pros?.length ? `<div class="ai-sec pros"><b>Pro</b>${li(a.pros)}</div>` : ''}${a.cons?.length ? `<div class="ai-sec cons"><b>Proti</b>${li(a.cons)}</div>` : ''}</div>
    ${a.priceComment ? `<div class="ai-sec"><b>Cena</b><p>${esc(a.priceComment)}</p></div>` : ''}
    ${a.questions?.length ? `<details class="ai-sec"><summary><b>Na co se zeptat (${a.questions.length})</b></summary>${li(a.questions)}</details>` : ''}`;
}
// AI rozbor dělá Claude v pondělní naplánované úloze; tady se jen zařazuje do fronty
const nextMonday = () => { // úloha běží v pondělí v 11:00
  const d = new Date(); d.setDate(d.getDate() + (d.getDay() === 1 && d.getHours() < 11 ? 0 : (8 - d.getDay()) % 7 || 7)); return d.toLocaleDateString('cs', { day: 'numeric', month: 'numeric' }); };
function aiHtml(l) {
  const a = l.ai, facts = l.aiFacts?.other || [];
  const btn = l.aiQueued
    ? `<button class="btn-ai queued owner-only" id="d_ai" title="Kliknutím zrušíte">⏳ Čeká na rozbor v pondělí ${nextMonday()}</button>`
    : `<button class="btn-ai owner-only" id="d_ai" title="Claude inzerát rozebere při pondělním hledání">${a ? '↻ Rozebrat znovu' : '✦ Chci AI rozbor'}</button>`;
  if (!a) return `<div class="ai-box empty"><div><b>AI rozbor</b><span>Upřímné hodnocení podle toho, co hledáte, rizika, otázky na makléře a údaje dohledané v textu. Udělá ho Claude při pondělním hledání.</span></div>${btn}</div>`;
  return `<div class="ai-box"><h4>AI rozbor <span>${new Date(a.at).toLocaleDateString('cs')}</span>${btn}</h4>${aiBlock(a)}
    ${facts.length || l.aiFacts?.easements || l.aiFacts?.access ? `<div class="ai-sec facts"><b>Vyčteno z textu</b><ul>${[
      l.aiFacts.access && `Přístup: ${l.aiFacts.access}`, l.aiFacts.easements && `Břemena: ${l.aiFacts.easements}`, l.aiFacts.condition && `Stav: ${l.aiFacts.condition}`, ...facts,
    ].filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div>`;
}
async function toggleAi(l) {
  try {
    upsert(await call('ai', { id: l.id, queue: !l.aiQueued }));
    toast(l.aiQueued ? 'Zrušeno' : `Zařazeno – Claude ho rozebere v pondělí ${nextMonday()}`, false, 3000);
  } catch (e) { toast(esc(e.message), true); }
}

// ---------- co hledám (profil pro AI i hlídač) ----------
function openProfile() {
  const dlg = $('#weights');
  dlg.innerHTML = `<div class="wbox"><h3>Co hledám</h3>
    <p class="hint">Podle tohoto textu hodnotí AI každý inzerát a týdenní hlídač vybírá, co vám nabídne k roztřídění. Pište normálně, jako byste to říkali makléři.</p>
    <textarea id="profTxt" rows="12">${esc(profile)}</textarea>
    <div class="wact"><button id="pCancel">Zrušit</button><button class="btn-primary" id="pSave">Uložit</button></div></div>`;
  dlg.hidden = false;
  $('#pCancel').onclick = () => (dlg.hidden = true);
  dlg.onclick = (e) => { if (e.target === dlg) dlg.hidden = true; };
  $('#pSave').onclick = async () => {
    try { const r = await call('settings', { profile: $('#profTxt').value }); profile = r.profile; dlg.hidden = true; toast('Uloženo – použije se při dalším hledání a AI rozboru'); }
    catch (e) { toast(esc(e.message), true); }
  };
}
$('#profileBtn').onclick = openProfile;

// ---------- třídírna: nové nálezy hlídače, rozhodování jako v Tinderu ----------
function renderInboxBtn() {
  const b = $('#inboxBtn');
  b.querySelector('b').textContent = inboxCount || '';
  b.classList.toggle('has', inboxCount > 0);
}
const S = { list: [], i: 0, undo: [], map: null, marker: null, photo: 0 };
async function openSorter() {
  $('#sorter').hidden = false;
  document.body.classList.add('sorting');
  $('#sCard').innerHTML = '<div class="s-empty"><span class="spin"></span> Načítám nálezy…</div>';
  try { S.list = await call('inbox'); } catch (e) { S.list = []; toast(esc(e.message), true); }
  // nejdřív to, co AI hodnotí nejlépe; odložené až na konec
  S.list.sort((a, b) => !!a.later - !!b.later || (b.ai?.score ?? 5.5) - (a.ai?.score ?? 5.5) || String(b.foundAt).localeCompare(String(a.foundAt)));
  S.i = 0; drawCard();
}
function closeSorter() {
  $('#sorter').hidden = true; document.body.classList.remove('sorting');
  inboxCount = S.list.length - S.i; renderInboxBtn();
}
function cardFacts(c) {
  const d = c.land || {}, out = [];
  const z = score.ZONING[d.zoning];
  if (c.landArea) out.push(['Pozemek', `${c.landArea.toLocaleString('cs')} m²`]);
  if (c.area) out.push(['Užitná plocha', `${c.area.toLocaleString('cs')} m²`]);
  if (z) out.push(['Stavba', z[0], d.zoning === 'ne' ? 'bad' : d.zoning === 'omezeně' ? 'meh' : 'ok']);
  const dam = c.lat && dams.length && Dams.near(c.lat, c.lng, dams, 10000)[0];
  if (dam) out.push(['Přehrada', `${dam.name}, ${fmtShore(dam.dist)}`, dam.dist <= 1000 ? 'ok' : '']);
  if (d.view) out.push(['Voda', d.view + (d.waterNote ? ` – ${d.waterNote}` : ''), d.view === 'výhled' || d.view === 'u vody' ? 'ok' : '']);
  if (d.flood != null) out.push(['Záplavy (odhad)', d.floodNote || (d.flood >= 0.5 ? 'riziko' : 'malé riziko'), d.flood >= 0.7 ? 'bad' : d.flood >= 0.4 ? 'meh' : 'ok']);
  if (d.praha) out.push(['Praha / Plzeň', `~${d.praha} / ~${d.plzen} min`]);
  if (d.utilities) out.push(['Sítě', d.utilities]);
  if (d.roadNote) out.push(['Okolí', d.roadNote + (d.rail ? ' · trať v údolí' : ''), d.road >= 0.5 ? 'meh' : '']);
  if (d.infraNote) out.push(['Plány', d.infraNote, 'meh']);
  return out;
}
function drawCard() {
  const c = S.list[S.i], box = $('#sCard');
  $('#sCount').textContent = S.list.length > S.i ? `zbývá ${S.list.length - S.i}` : '';
  $('#sUndo').disabled = !S.undo.length;
  inboxCount = S.list.length - S.i; renderInboxBtn();
  if (!c) {
    box.innerHTML = `<div class="s-empty"><b>Hotovo, vše roztříděno</b><span>Nové nálezy přidá týdenní hlídač. Můžete také nahrát soubor s nálezy (tlačítko nahoře).</span><button class="btn-primary" id="sDone">Zpět na mapu</button></div>`;
    $('#sDone').onclick = closeSorter;
    return;
  }
  S.photo = 0;
  const ahead = S.list[S.i + 1]?.images?.[0]; // fotka další karty předem, ať se po rozhodnutí objeví hned
  if (ahead) Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: ahead });
  const imgs = c.images || [], ai = c.ai;
  const fake = { ...c, features: { type: Scrape.detectFeatures({ ...c, params: {} }).type, deal: c.deal } };
  box.innerHTML = `
    <div class="s-media ${imgs.length ? '' : 'nomedia'}">
      ${imgs.length ? `<img src="${esc(imgs[0])}" alt="" referrerpolicy="no-referrer" draggable="false"><div class="s-dots">${imgs.slice(0, 12).map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
      <div id="sMap" class="s-map"></div>
      <span class="s-stamp yes">ULOŽIT</span><span class="s-stamp no">ZAHODIT</span><span class="s-stamp super">PROHLÍDKA</span>
      <div class="s-badges"><span>${esc(fake.features.type)}${isRent(c) ? ' · pronájem' : ''}</span>${c.later ? '<span>odložené</span>' : ''}</div>
    </div>
    <div class="s-body">
      <div class="s-src">${esc(c.source || '')} · nalezeno ${esc(c.foundAt || '')}</div>
      <h2>${esc(c.title)}</h2>
      <div class="s-price">${fmtListPrice(c)}</div>
      <div class="s-place">${ICON.pin} ${esc(c.address || c.city || 'poloha neuvedena')}</div>
      <div class="s-ai">${ai ? aiBlock(ai) : `<div class="ai-box empty"><div><b>AI zatím nehodnotila</b><span>Claude ho ohodnotí při pondělním hledání (${nextMonday()}), pokud ho do té doby neroztřídíte.</span></div></div>`}</div>
      <dl class="s-facts">${cardFacts(c).map(([k, v, cls]) => `<div class="${cls || ''}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${c.description ? `<details class="s-desc"><summary>Text inzerátu</summary><p>${esc(c.description)}</p></details>` : ''}
      <a class="s-link" href="${esc(c.url)}" target="_blank" rel="noopener">${ICON.ext} Otevřít inzerát</a>
    </div>`;
  // mapa: bez fotek je hlavním obrázkem letecký snímek
  if (S.map) { S.map.remove(); S.map = null; }
  if (c.lat) {
    S.map = L.map('sMap', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false })
      .setView([c.lat, c.lng], imgs.length ? 10 : 14);
    L.tileLayer(imgs.length ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 }).addTo(S.map);
    if (!imgs.length) waterLayer.getLayers().forEach((t) => L.tileLayer(t._url, t.options).addTo(S.map));
    L.marker([c.lat, c.lng], { icon: L.divIcon({ className: '', html: `<div class="pin">${mark(kindOf(fake))}${fmtPinPrice(c)}</div>`, iconSize: [0, 0] }) }).addTo(S.map);
    setTimeout(() => S.map?.invalidateSize(), 50);
  } else $('#sMap').remove();
  const img = $('.s-media img', box);
  if (img) {
    img.onerror = () => { img.remove(); $('.s-media', box).classList.add('nomedia'); };
    img.onclick = (e) => { // klik vpravo/vlevo na fotce = další/předchozí
      if (S.dragged) return (S.dragged = false);
      S.photo = (S.photo + (e.offsetX > img.clientWidth / 2 ? 1 : -1) + imgs.length) % imgs.length;
      img.src = imgs[S.photo];
      box.querySelectorAll('.s-dots i').forEach((d, i) => d.classList.toggle('on', i === S.photo));
    };
  }
  box.style.transform = ''; box.className = 's-card';
}
async function decide(action, extra = {}) {
  const c = S.list[S.i];
  if (!c || S.busy) return;
  S.busy = true;
  const box = $('#sCard');
  box.classList.add('fly-' + (action === 'save' ? (extra.status === 'prohlídka' ? 'up' : 'right') : action === 'reject' ? 'left' : 'down'));
  try {
    const r = await call('decide', { id: c.id, action, ...extra });
    if (action === 'save') { splash(extra.status ? $('#sSuper') : $('#sYes')); upsert(r); toast(`Uloženo na mapu${r.geo?.status === 'pending' ? ' – analyzuji okolí' : ''}`, false, 1800); }
    if (action === 'later') S.list.push({ ...c, later: true });
    S.undo.push({ c, action });
    await new Promise((r) => setTimeout(r, 180));
    S.i++;
  } catch (e) { toast(esc(e.message), true); }
  S.busy = false;
  drawCard();
}
async function undoLast() {
  const u = S.undo.pop();
  if (!u) return;
  if (u.action === 'save') { toast('Uložený inzerát je na mapě – smazat ho můžete tam.', false, 4000); return drawCard(); }
  try {
    if (u.action === 'reject') await call('decide', { id: u.c.id, action: 'undo' });
    if (u.action === 'later') S.list.pop();
    S.i--; S.list[S.i] = u.c;
  } catch (e) { toast(esc(e.message), true); }
  drawCard();
}
// tažení karty prstem nebo myší: doprava uložit, doleva zahodit, nahoru na prohlídku
(() => {
  const box = $('#sCard');
  let x0 = null, y0 = 0, dx = 0, dy = 0;
  box.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.s-media') || S.busy) return; // táhne se za fotku/mapu, text pod ní se normálně posouvá
    x0 = e.clientX; y0 = e.clientY; dx = dy = 0; box.setPointerCapture(e.pointerId); box.classList.add('drag');
  });
  box.addEventListener('pointermove', (e) => {
    if (x0 == null) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    box.style.transform = `translate(${dx}px, ${Math.min(dy, 40)}px) rotate(${dx / 18}deg)`;
    box.dataset.hint = dy < -90 && Math.abs(dx) < 90 ? 'super' : dx > 60 ? 'yes' : dx < -60 ? 'no' : '';
  });
  const end = () => {
    if (x0 == null) return;
    x0 = null; box.classList.remove('drag'); delete box.dataset.hint;
    S.dragged = Math.abs(dx) + Math.abs(dy) > 8;
    if (dy < -110 && Math.abs(dx) < 110) return decide('save', { status: 'prohlídka', rating: 4 });
    if (dx > 110) return decide('save');
    if (dx < -110) return decide('reject');
    box.style.transform = '';
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
})();
$('#inboxBtn').onclick = openSorter;
$('#sClose').onclick = closeSorter;
$('#sNo').onclick = () => decide('reject');
$('#sYes').onclick = () => decide('save');
$('#sSuper').onclick = () => decide('save', { status: 'prohlídka', rating: 4 });
$('#sLater').onclick = () => decide('later');
$('#sUndo').onclick = undoLast;
document.addEventListener('keydown', (e) => {
  if ($('#sorter').hidden || e.target.closest('input, textarea, select')) return;
  const k = { ArrowLeft: () => decide('reject'), ArrowRight: () => decide('save'), ArrowUp: () => decide('save', { status: 'prohlídka', rating: 4 }),
    ArrowDown: () => decide('later'), Backspace: undoLast, z: undoLast, Escape: closeSorter, ' ': () => $('.s-media img')?.click() }[e.key];
  if (k) { e.preventDefault(); k(); }
});
// ruční import: výsledky starého hlídače (data.json) nebo soubor od nového
$('#sImport').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const cands = Inbox.parse(JSON.parse(await f.text()));
    if (!cands.length) throw new Error('V souboru nejsou žádné nabídky');
    const r = await call('ingest', { candidates: cands });
    const sk = Object.entries(r.skipped).map(([k, n]) => `${n}× ${k}`).join(', ');
    toast(`Přidáno ${r.added} nových nálezů${sk ? ` (přeskočeno: ${sk})` : ''}`, false, 6000);
    openSorter();
  } catch (err) { toast('Import selhal: ' + esc(err.message), true, 6000); }
};

initFilters();
pinSize();
load().then(() => {
  loadReach();
  const pts = listings.filter((l) => l.lat).map((l) => [l.lat, l.lng]);
  if (pts.length && !hadView) map.fitBounds(pts, { padding: [60, 60], maxZoom: 13 });
}).catch((e) => { $('#list').innerHTML = `<div class="empty"><b>Seznam se nepodařilo načíst</b><p>${esc(e.message)}</p><button type="button" class="btn-primary" id="retry">Zkusit znovu</button></div>`; $('#retry').onclick = () => location.reload(); });
