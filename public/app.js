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
  river: '<svg viewBox="0 0 24 24"><path d="M3 6c3 0 3 3 6 3s3-3 6-3 3 3 6 3M3 14c3 0 3 3 6 3s3-3 6-3 3 3 6 3"/></svg>',
};
const STATUS = { 'nový': 'Nový', 'zajímavý': 'Zajímavý', 'prohlídka': 'Na prohlídku', 'zamítnutý': 'Zamítnutý' };
// přepínač nahoře: skupiny typů (Chata a Chalupa sledujeme dohromady)
const KINDS = [['all', 'Vše', null], ['house', 'Domy', ['Dům']], ['cottage', 'Chaty a chalupy', ['Chata', 'Chalupa']], ['land', 'Pozemky', ['Pozemek']], ['flat', 'Byty', ['Byt']]];
const kindOf = (l) => KINDS.find((k) => k[2]?.includes(l.features?.type))?.[0] || 'house';
const PRAHA = [50.0833, 14.4213];

const fmtDist = (m) => (m == null ? '–' : m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`);
const fmtPrice = (p) => (p ? `${(p / 1e6).toFixed(p < 1e7 ? 2 : 1).replace('.', ',')} mil. Kč` : 'cena na dotaz');
const fmtPriceShort = (p) => (p ? `${(p / 1e6).toFixed(1).replace('.', ',')} M` : '?');
const isRent = (l) => (l.deal || l.features?.deal) === 'pronájem';
const fmtListPrice = (l) => (isRent(l) ? (l.price ? `${l.price.toLocaleString('cs')} Kč/měs.` : l.priceText || 'nájem na dotaz') : l.price ? fmtPrice(l.price) : l.priceText || fmtPrice(null));
const fmtPinPrice = (l) => (isRent(l) ? (l.price ? `${l.price < 1e4 ? (l.price / 1e3).toFixed(1).replace('.', ',').replace(',0', '') : Math.round(l.price / 1e3)} tis./m.` : 'nájem') : fmtPriceShort(l.price));

const bestSignal = (g) => (g.signal ? Math.max(...Object.values(g.signal).map((o) => o['4g'] || 0)) : null);
const pubMin = (g, k) => Math.min(g.transit?.[k]?.train?.total ?? Infinity, g.transit?.[k]?.bus?.total ?? Infinity);
const fmtMin = (m) => (m == null || m === Infinity ? '–' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);

let listings = [], selectedId = null, pickMode = false;
const markerById = {};
const state = JSON.parse(localStorage.getItem('rm.state') || '{}');
state.f ||= { hideRejected: true };
state.f.kind ||= 'all';
state.sort ||= 'rating';
const persist = () => localStorage.setItem('rm.state', JSON.stringify(state));

// ---------- mapa ----------
const map = L.map('map', { zoomControl: false }).setView([49.95, 14.0], 9);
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
  if (!l.params) return l;
  const f = Scrape.detectFeatures(l), ai = l.aiFacts || {};
  for (const k of AI_FEATS) if (f[k] == null && ai[k] != null) f[k] = ai[k];
  if (l.deal) f.deal = l.deal;
  l.features = { ...f, ...(l.featureOverrides || {}) };
  return l;
};
const sc = (l) => score(l, weights);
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
  work();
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
    ? '<span class="who" title="Jste přihlášen – můžete přidávat a upravovat">● přihlášen</span>'
    : '<button class="link" id="loginBtn">Přihlásit</button>';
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
    toast(esc(r.message) + (r.devLink ? `<br><a href="${esc(r.devLink)}" style="color:#fff">[vývoj] přihlásit</a>` : ''), false, 15000);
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

// ---------- filtry ----------
const F = ['q', 'deal', 'price', 'land', 'water', 'river', 'train', 'bus', 'praha', 'pub', 'shop', 'sig', 'score', 'rating'];
const C = ['noflood', 'ownLand', 'garage', 'ownWater', 'electricity', 'hideRejected'];
function initFilters() {
  $('#kinds').onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    state.f.kind = k; render();
  };
  F.forEach((k) => { const el = $('#f_' + k); el.value = state.f[k] ?? ''; el.oninput = () => { state.f[k] = el.value; render(); }; });
  C.forEach((k) => { const el = $('#f_' + k); el.checked = !!state.f[k]; el.onchange = () => { state.f[k] = el.checked; render(); }; });
  $('#sort').value = state.sort;
  $('#sort').onchange = () => { state.sort = $('#sort').value; render(); };
  $('#resetFilters').onclick = (e) => { e.preventDefault(); state.f = { hideRejected: true, kind: state.f.kind }; initFilters(); render(); };
  syncFilters();
}
function syncFilters() {
  const base = listings.filter((l) => !(state.f.hideRejected && l.status === 'zamítnutý'));
  $('#kinds').innerHTML = KINDS.map(([k, label]) => {
    const n = k === 'all' ? base.length : base.filter((l) => kindOf(l) === k).length;
    return (n || k === 'all' || k === state.f.kind) ? `<button type="button" role="tab" aria-selected="${k === state.f.kind}" data-k="${k}">${label}<small>${n}</small></button>` : '';
  }).join('');
  document.body.dataset.kind = state.f.kind;
  const n = F.filter((k) => state.f[k]).length + C.filter((k) => k !== 'hideRejected' && state.f[k]).length;
  $('#filterCount').textContent = n || '';
}
const NO = ['není', 'jen pod stavbou'];
const yes = (v) => v === true || (typeof v === 'string' && !NO.includes(v));
function passes(l) {
  const f = state.f, g = l.geo || {}, ft = l.features || {};
  if (f.hideRejected && l.status === 'zamítnutý') return false;
  if (f.kind !== 'all' && kindOf(l) !== f.kind) return false;
  if (f.deal && (isRent(l) ? 'pronájem' : 'prodej') !== f.deal) return false;
  if (f.q && !`${l.title} ${l.address} ${l.city} ${l.description} ${l.note} ${l.ai?.summary || ''}`.toLowerCase().includes(f.q.toLowerCase())) return false;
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
  water: (a, b) => (a.geo?.water?.nearest?.dist ?? INF) - (b.geo?.water?.nearest?.dist ?? INF),
  praha: (a, b) => (a.geo?.drive?.praha?.min ?? INF) - (b.geo?.drive?.praha?.min ?? INF),
  prahaPub: (a, b) => Math.min(pubMin(a.geo || {}, 'praha'), INF) - Math.min(pubMin(b.geo || {}, 'praha'), INF),
  shop: (a, b) => (a.geo?.shops?.[0]?.dist ?? INF) - (b.geo?.shops?.[0]?.dist ?? INF),
  train: (a, b) => (a.geo?.train?.dist ?? INF) - (b.geo?.train?.dist ?? INF),
  land: (a, b) => (b.landArea || 0) - (a.landArea || 0),
};

// ---------- seznam + značky ----------
function metricChips(l) {
  const g = l.geo || {};
  if (g.status === 'pending' && !g.updatedAt) return '<span class="m pending"><span class="spin"></span> analyzuji okolí…</span>';
  if (g.status === 'nopos') return '<span class="m floodnear">chybí poloha – zadejte v detailu</span>';
  const out = [];
  if (g.flood?.inside?.length) out.push(`<span class="m flood">${ICON.flood} záplavy ${g.flood.inside.at(-1)}</span>`);
  else if (g.flood?.near200?.length) out.push(`<span class="m floodnear">${ICON.flood} záplavy do 200 m</span>`);
  if (g.water?.nearest) out.push(`<span class="m water" title="${esc(g.water.nearest.kind + ' ' + (g.water.nearest.name || ''))}">${ICON.water} ${fmtDist(g.water.nearest.dist)}</span>`);
  if (g.train) out.push(`<span class="m train" title="${esc(g.train.name)}">${ICON.train} ${fmtDist(g.train.dist)}</span>`);
  if (g.bus) out.push(`<span class="m bus" title="${esc(g.bus.name)}">${ICON.bus} ${fmtDist(g.bus.dist)}</span>`);
  if (g.signal) { const b = bestSignal(g); out.push(`<span class="m ${b >= 3 ? 'sig' : 'nosig'}" title="Nejlepší 4G signál z operátorů (ČTÚ, venku)">${ICON.signal} ${b ? score.SIGNAL[b] : 'bez signálu'}</span>`); }
  if (g.shops?.[0]) out.push(`<span class="m shop" title="${esc(g.shops[0].name)}">${ICON.cart} ${fmtDist(g.shops[0].dist)}</span>`);
  if (g.drive?.praha) out.push(`<span class="m car" title="Do centra Prahy: autem / veřejnou dopravou">Praha ${ICON.car} ${g.drive.praha.min}${pubMin(g, 'praha') < Infinity ? ` · ${ICON.train} ${pubMin(g, 'praha')}` : ''} min</span>`);
  if (g.status === 'pending') out.push('<span class="m pending"><span class="spin"></span></span>');
  return out.join('');
}
// ---------- automatické hodnocení ----------
const scoreCls = (t) => (t >= 70 ? 'hi' : t >= 50 ? 'mid' : 'lo');
function scoreBadge(l) {
  const r = sc(l);
  return r.pending ? '<span class="score pend" title="Počítám okolí…">…</span>' : `<span class="score ${scoreCls(r.total)}" data-score="${l.id}">${r.total}</span>`;
}
function scoreRows(sc) {
  return `<table class="score-tab">${sc.rows.map((r) => `<tr class="${r.pts == null ? 'unk' : r.pts < 0 ? 'neg' : r.pts === 0 && r.max ? 'zero' : 'pos'}">
    <td>${esc(r.label)}</td><td>${esc(r.value ?? 'neznámé')}</td><td>${r.pts == null ? '?' : (r.pts > 0 ? '+' : r.pts < 0 ? '−' : '') + Math.abs(r.pts)}${r.max ? `<small>/${r.max}</small>` : ''}</td></tr>`).join('')}</table>
    ${sc.unknown ? `<div class="hint">${sc.unknown}× údaj chybí → 0 bodů (doplníte v detailu kliknutím na vybavení).</div>` : ''}`;
}
const pop = $('#scorePop');
document.addEventListener('mouseover', (e) => {
  const b = e.target.closest('[data-score]');
  if (!b) return (pop.hidden = true);
  const l = listings.find((x) => x.id === b.dataset.score), res = sc(l), r = b.getBoundingClientRect();
  pop.innerHTML = `<div class="sp-head"><span class="score ${scoreCls(res.total)}">${res.total}</span><div><b>Automatické hodnocení</b><small>ze 100 bodů · proč tolik:</small></div></div>${scoreRows(res)}`;
  pop.hidden = false;
  const top = Math.min(r.top, innerHeight - pop.offsetHeight - 10);
  pop.style.left = r.right + 10 + 'px'; pop.style.top = Math.max(10, top) + 'px';
});

function render() {
  syncFilters(); persist();
  const vis = listings.filter(passes).sort(SORTS[state.sort]);
  $('#count').textContent = listings.length ? `${vis.length} z ${listings.length} nemovitostí` : '';
  $('#list').innerHTML = vis.length ? vis.map((l) => `
    <div class="card ${l.id === selectedId ? 'sel' : ''} ${l.status === 'zamítnutý' ? 'rejected' : ''}" data-id="${l.id}">
      <button class="del" data-del="${l.id}" title="Smazat ze seznamu">${ICON.trash}</button>
      <div class="thumb ${l.imagesLocal?.length ? '' : 'noimg'}" style="background-image:url('${esc(l.imagesLocal?.[0] || '')}')"><span class="type">${esc(l.features?.type || '')}${isRent(l) ? ' · nájem' : ''}</span>${scoreBadge(l)}</div>
      <div>
        ${l.rating ? `<span class="stars">${'★'.repeat(l.rating)}</span>` : ''}
        <h3 style="padding-right:${l.rating ? l.rating * 12 + 6 : 0}px">${esc(l.title)}</h3>
        <div class="price">${fmtListPrice(l)}${l.ai?.score != null ? `<span class="aiscore" title="${esc('AI: ' + l.ai.verdict)}">AI ${l.ai.score}/10</span>` : ''}${l.aiQueued ? '<span class="aiscore" title="Čeká na pondělní AI rozbor">AI ⏳</span>' : ''}</div>
        <div class="place">${esc(l.address || l.city || '')}${l.landArea ? ` · pozemek ${l.landArea.toLocaleString('cs')} m²` : ''}</div>
        <div class="metrics">${landChips(l)}${l.features?.type !== 'Pozemek' && l.features?.ownLand === false ? `<span class="m noland" title="Podle inzerátu není pozemek ve vlastnictví (např. pronájem)">⚠ bez vlastního pozemku</span>` : l.features?.type !== 'Pozemek' && l.features?.ownLand === 'jen pod stavbou' ? `<span class="m landwarn" title="Pozemek v inzerátu není větší než stavba – okolní pozemek pravděpodobně není váš">⚠ pozemek jen pod stavbou</span>` : ''}${metricChips(l)}</div>
      </div>
    </div>`).join('')
    : listings.length ? '<div class="empty"><b>Nic neodpovídá filtrům</b>Zkuste některý filtr uvolnit.</div>'
      : '<div class="empty"><b>Zatím žádné nemovitosti</b>Vložte nahoře odkaz na inzerát ze Sreality, Bezrealitek, Realinga nebo jiného webu. Aplikace načte údaje, fotky a spočítá vzdálenost k vodě, vlaku, autobusu a do Prahy.</div>';

  markersLayer.clearLayers();
  for (const l of vis) {
    if (!l.lat) continue;
    const cls = [kindOf(l), l.rating >= 4 ? 'fav' : '', l.status === 'prohlídka' ? 'view' : '', l.status === 'zamítnutý' ? 'rejected' : '', l.geo?.flood?.inside?.length ? 'flood' : '', l.id === selectedId ? 'sel' : ''].join(' ');
    const m = L.marker([l.lat, l.lng], {
      icon: L.divIcon({ className: '', html: `<div class="pin ${cls}">${l.geo?.water?.nearest?.dist <= 300 ? `<i class="wd" title="voda do 300 m">${ICON.water}</i>` : ''}${l.rating >= 4 ? '★ ' : ''}${fmtPinPrice(l)}</div>`, iconSize: [0, 0] }),
      zIndexOffset: l.id === selectedId ? 1000 : l.rating * 10,
    }).on('click', () => select(l.id)).addTo(markersLayer);
    m.bindTooltip(esc(l.title), { direction: 'top', offset: [0, -30] });
    m.on('mouseover', () => hoverCard(l.id, true)).on('mouseout', () => hoverCard(l.id, false));
    markerById[l.id] = m;
  }
  if (selectedId) { renderDetail(); drawContext(); }
}
$('#list').onclick = (e) => {
  const del = e.target.closest('[data-del]');
  if (del) return removeListing(listings.find((x) => x.id === del.dataset.del));
  const c = e.target.closest('.card'); if (c) select(c.dataset.id, true);
};
// najetí myší na kartu → zvýraznit značku na mapě (a naopak)
let hovered = null;
function hoverMarker(id, on) {
  const m = markerById[id], el = m?.getElement()?.firstElementChild;
  if (!el) return;
  el.classList.toggle('hover', on);
  m.setZIndexOffset(on ? 5000 : id === selectedId ? 1000 : 0);
}
function hoverCard(id, on) { document.querySelector(`.card[data-id="${id}"]`)?.classList.toggle('hover', on); }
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
  await call('delete', { id: l.id });
  listings = listings.filter((x) => x.id !== l.id);
  if (selectedId === l.id) { selectedId = null; $('#detail').hidden = true; $('#mapWrap').classList.remove('has-detail'); contextLayer.clearLayers(); }
  render();
  toast('Smazáno');
}

// ---------- výběr: kontext na mapě ----------
function select(id, fly = false) {
  selectedId = id;
  render();
  const l = listings.find((x) => x.id === id);
  if (fly && l?.lat) {
    // posunout střed doleva, aby nemovitost nebyla schovaná pod panelem detailu
    const z = Math.max(map.getZoom(), 14), panel = $('#detail').offsetWidth || 0;
    const c = map.unproject(map.project([l.lat, l.lng], z).add([panel / 2, 0]), z);
    map.flyTo(c, z, { duration: 0.6 });
  }
  document.querySelector(`.card[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function poiIcon(kind) { return L.divIcon({ className: '', html: `<div class="poi ${kind}">${ICON[kind === 'shop' ? 'cart' : kind]}</div>`, iconSize: [0, 0] }); }
function drawContext() {
  contextLayer.clearLayers();
  const l = listings.find((x) => x.id === selectedId);
  if (!l?.lat) return;
  const g = l.geo || {}, here = [l.lat, l.lng];
  [500, 1000].forEach((r) => L.circle(here, { radius: r, color: '#0b4f71', weight: 1, opacity: 0.35, fill: false, dashArray: '4 6', interactive: false }).addTo(contextLayer));
  for (const w of g.water?.features || []) {
    const style = { color: '#1c7ed6', weight: w.kind === 'řeka' ? 5 : w.kind === 'potok' ? 3 : 2, opacity: 0.9, fillColor: '#4dabf7', fillOpacity: 0.45 };
    (w.area ? L.polygon(w.coords, style) : L.polyline(w.coords, style)).bindTooltip(esc(`${w.kind}${w.name ? ' ' + w.name : ''}`), { sticky: true }).addTo(contextLayer);
  }
  const line = (to, kind, text) => {
    if (!to) return;
    L.polyline([here, to], { color: getComputedStyle(document.documentElement).getPropertyValue('--' + kind), weight: 2.5, dashArray: '6 6' }).addTo(contextLayer)
      .bindTooltip(text, { permanent: true, direction: 'center', className: 'dist-label ' + kind });
  };
  const w = g.water?.nearest;
  if (w?.at) line(w.at, 'water', `${ICON.water.replace('<svg', '<svg style="width:11px;height:11px;vertical-align:-1px"')} ${fmtDist(w.dist)}`);
  const r = g.water?.river;
  if (r?.at && r.dist !== w?.dist) line(r.at, 'water', `${esc(r.name || 'řeka')} ${fmtDist(r.dist)}`);
  if (g.train) { line([g.train.lat, g.train.lng], 'train', `🚆 ${fmtDist(g.train.dist)}`); L.marker([g.train.lat, g.train.lng], { icon: poiIcon('train') }).bindTooltip(esc(g.train.name)).addTo(contextLayer); }
  (g.trainStations || []).slice(1).forEach((s) => L.marker([s.lat, s.lng], { icon: poiIcon('train'), opacity: 0.7 }).bindTooltip(`${esc(s.name)} · ${fmtDist(s.dist)}`).addTo(contextLayer));
  (g.shops || []).forEach((s) => L.marker([s.lat, s.lng], { icon: poiIcon('shop') }).bindTooltip(`${esc(s.name)} · ${fmtDist(s.dist)}${s.carMin ? ` · ${s.carMin} min autem` : ''}`).addTo(contextLayer));
  if (g.bus) { line([g.bus.lat, g.bus.lng], 'bus', `🚌 ${fmtDist(g.bus.dist)}`); L.marker([g.bus.lat, g.bus.lng], { icon: poiIcon('bus') }).bindTooltip(esc(g.bus.name)).addTo(contextLayer); }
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
function tile(cls, icon, k, v, s) { return `<div class="tile ${cls}"><div class="k">${icon || ''} ${k}</div><div class="v">${v}</div>${s ? `<div class="s" title="${esc(s)}">${esc(s)}</div>` : ''}</div>`; }
const FEATS = [['ownLand', 'Vlastní pozemek'], ['garage', 'Garáž'], ['parking', 'Parkování'], ['water', 'Voda'], ['ownWater', 'Vlastní zdroj vody'], ['electricity', 'Elektřina'], ['sewer', 'Odpad'], ['gas', 'Plyn'], ['heating', 'Vytápění'], ['cellar', 'Sklep']];
function featHtml(l) {
  const ov = l.featureOverrides || {};
  return FEATS.map(([k, label]) => {
    const v = l.features?.[k];
    const cls = yes(v) ? 'yes' : v === false || NO.includes(v) ? 'no' : 'unk';
    const txt = v === true ? 'ano' : v === false ? 'ne' : v == null ? 'neuvedeno' : v;
    return `<div class="feat ${cls} ${k in ov ? 'edited' : ''}" data-k="${k}" title="Kliknutím přepnete ano / ne / neuvedeno"><span>${label}</span><span>${esc(txt)}</span></div>`;
  }).join('');
}
function renderDetail() {
  const l = listings.find((x) => x.id === selectedId);
  const el = $('#detail');
  if (!l) { el.hidden = true; return; }
  if (!el.hidden && el.dataset.id === l.id && document.activeElement?.id === 'd_note') return; // nepřepisovat rozepsanou poznámku
  el.dataset.id = l.id;
  const scroll = el.hidden ? 0 : el.scrollTop;
  const g = l.geo || {}, imgs = l.imagesLocal || [];
  const pending = g.status === 'pending';
  const fl = g.flood;
  const floodTile = !fl ? tile('', ICON.flood, 'Záplavové území', pending ? '<span class="spin"></span>' : '?', 'nezjištěno')
    : fl.inside.length ? tile('bad wide', ICON.flood, 'Záplavové území', `UVNITŘ – ${fl.inside.join(', ')}`, `tok ${fl.river || ''} · Q5 = voda jednou za 5 let, Q100 = stoletá voda`)
    : fl.near200.length ? tile('warn wide', ICON.flood, 'Záplavové území', `mimo, ale do 200 m (${fl.near200.join(', ')})`, `tok ${fl.river || ''} – ověřte výškový rozdíl`)
    : tile('good wide', ICON.flood, 'Záplavové území', 'mimo záplavová území', 'dle map VÚV T.G.M. (Q5–Q500)');
  const ws = g.water || {};
  const transit = `https://www.google.com/maps/dir/?api=1&origin=${l.lat},${l.lng}&destination=${PRAHA}&travelmode=transit`;
  const idos = `https://idos.cz/vlakyautobusy/spojeni/?f=${encodeURIComponent(l.city || '')}&t=${encodeURIComponent('Praha')}`;
  const m2 = l.features?.type === 'Pozemek' ? l.landArea : l.area;
  const perM2 = l.price && m2 && !isRent(l) ? Math.round(l.price / m2).toLocaleString('cs') + ' Kč/m²' : '';

  el.innerHTML = `
    <button class="d-close" title="Zavřít">×</button>
    ${imgs.length ? `<div class="gallery">
      <div class="main" style="background-image:url('${esc(imgs[0])}')"><span class="count">${imgs.length} fotek</span></div>
      ${imgs.length > 1 ? `<div class="strip">${imgs.map((s, i) => `<div data-i="${i}" class="${i ? '' : 'on'}" style="background-image:url('${esc(s)}')"></div>`).join('')}</div>` : ''}
    </div>` : '<div class="d-nophoto"></div>'}
    <div class="d-body">
      <div class="d-src">${esc(l.source)} · ${esc(l.features?.type || '')}${isRent(l) ? ' · pronájem' : ''}</div>
      <h2>${esc(l.title)}</h2>
      <div class="d-price">${fmtListPrice(l)}<small>${perM2}</small></div>
      <div class="d-place">${esc(l.address || l.city || '')} ${l.locPrecision ? `<span class="prec">(poloha: ${esc(String(l.locPrecision).toLowerCase())})</span>` : ''}</div>
      <div class="d-row">
        <div class="rate">${[1, 2, 3, 4, 5].map((n) => `<button data-r="${n}" class="${n <= l.rating ? 'on' : ''}" title="${n} z 5">★</button>`).join('')}</div>
        <select id="d_status" ${owner ? '' : 'disabled'}>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>

      ${(() => { const r = sc(l); return r.pending ? '' : `<h4>Automatické hodnocení <button class="link owner-only" data-weights>upravit váhy</button></h4><div class="score-detail"><span class="score big ${scoreCls(r.total)}">${r.total}</span><div>${scoreRows(r)}</div></div>`; })()}

      ${aiHtml(l)}

      <h4>Okolí a doprava ${pending ? '<span class="spin"></span>' : ''}</h4>
      ${g.status === 'nopos' ? '<div class="err">Inzerát neobsahuje polohu. Klikněte na „Upravit polohu“ a označte místo v mapě.</div>' : ''}
      <div class="env">
        ${tile('water', ICON.water, 'Nejbližší voda', ws.nearest ? fmtDist(ws.nearest.dist) : pending ? '<span class="spin"></span>' : '> 3 km', ws.nearest ? `${ws.nearest.kind}${ws.nearest.name ? ' ' + ws.nearest.name : ''}` : '')}
        ${tile('water', ICON.river, 'Řeka / větší voda', ws.river ? fmtDist(ws.river.dist) : pending ? '<span class="spin"></span>' : '> 3 km', ws.river ? `${ws.river.name || ws.river.kind}` : ws.named ? `nejbližší pojmenovaná: ${ws.named.name} (${fmtDist(ws.named.dist)})` : '')}
        ${tile('train', ICON.train, 'Vlak', g.train ? fmtDist(g.train.dist) : pending ? '<span class="spin"></span>' : '> 10 km', g.train ? `${g.train.name}${g.train.lines?.length ? ' · ' + g.train.lines.join(', ') : ''}` : '')}
        ${tile('bus', ICON.bus, 'Autobus', g.bus ? fmtDist(g.bus.dist) : pending ? '<span class="spin"></span>' : '> 3 km', g.bus ? `${g.bus.name}${g.bus.lines?.length ? ' · linky ' + g.bus.lines.join(', ') : ''}${g.busStops500 > 1 ? ` · ${g.busStops500} zastávky do 500 m` : ''}` : '')}
        ${floodTile}
      </div>
      <h4>Cesta do Prahy a Plzně</h4>
      ${tripsHtml(g, pending)}
      <h4>Signál mobilu <span class="hint" style="text-transform:none;letter-spacing:0">(ČTÚ – simulace venku)</span></h4>
      ${signalHtml(g, pending)}
      <h4>Nákupy</h4>
      ${g.shops?.length ? `<div class="shops">${g.shops.map((s) => `<div class="shop">${ICON.cart}<b>${esc(s.name)}</b><span>${fmtDist(s.dist)}${s.carMin ? ` · ${s.carMin} min autem` : ''}</span></div>`).join('')}</div>` : `<div class="hint">${pending ? '<span class="spin"></span> hledám…' : 'Supermarket do 12 km nenalezen.'}</div>`}
      <div class="links">
        <a href="${transit}" target="_blank" rel="noopener">${ICON.train} MHD/vlak do Prahy (Google)</a>
        ${l.city ? `<a href="${idos}" target="_blank" rel="noopener">${ICON.bus} Spojení IDOS</a>` : ''}
        <a href="https://mapy.com/zakladni?x=${l.lng}&y=${l.lat}&z=16&source=coor&id=${l.lng}%2C${l.lat}" target="_blank" rel="noopener">${ICON.pin} Mapy.com</a>
        <a href="https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}" target="_blank" rel="noopener">${ICON.pin} Google Maps</a>
      </div>
      ${g.errors?.length ? `<div class="err">Část dat se nepodařilo načíst: ${esc(g.errors.join(' · '))} <button class="more owner-only" id="d_regeo">Přepočítat okolí</button></div>` : ''}

      <h4>Pozemek a vybavení</h4>
      ${landHtml(l)}
      <div class="env" style="margin-bottom:8px">
        ${l.features?.type === 'Pozemek' ? '' : tile('', '', 'Užitná plocha', l.area ? `${l.area.toLocaleString('cs')} m²` : '–')}
        ${tile(l.features?.type === 'Pozemek' ? 'wide' : '', '', 'Pozemek', l.landArea ? `${l.landArea.toLocaleString('cs')} m²` : '–')}
      </div>
      <div class="feats">${featHtml(l)}</div>
      <div class="hint">Údaje jsou z parametrů inzerátu a z popisu. Kliknutím na řádek je opravíte (ano → ne → neuvedeno).</div>

      <h4>Moje poznámka</h4>
      <textarea id="d_note" ${owner ? '' : 'readonly'} placeholder="${owner ? 'Dojmy, otázky na makléře, termín prohlídky…' : ''}">${esc(l.note)}</textarea>

      ${l.description ? `<h4>Popis z inzerátu</h4><div class="desc">${esc(l.description)}</div><button class="more">Zobrazit celý popis</button>` : ''}

      <div class="actions">
        <a href="${esc(l.url)}" target="_blank" rel="noopener">${ICON.ext} Otevřít inzerát</a>
        ${l.originalUrl ? `<a href="${esc(l.originalUrl)}" target="_blank" rel="noopener">${ICON.ext} Původní zdroj</a>` : ''}
        <button id="d_pick" class="owner-only">${ICON.pin} Upravit polohu</button>
        <button id="d_refresh" class="owner-only">${ICON.refresh} Načíst znovu</button>
        <button id="d_delete" class="danger owner-only">${ICON.trash} Smazat</button>
      </div>
      <div class="hint">Přidáno ${new Date(l.addedAt).toLocaleDateString('cs')}${g.updatedAt ? ` · okolí analyzováno ${new Date(g.updatedAt).toLocaleString('cs')}` : ''}${g.waterSource ? ` · voda z ${g.waterSource}` : ''}${g.stopsSource ? ` · zastávky z ${g.stopsSource}` : ''}</div>
    </div>`;
  el.hidden = false;
  $('#mapWrap').classList.add('has-detail');
  el.scrollTop = scroll;

  $('.d-close', el).onclick = () => { selectedId = null; el.hidden = true; $('#mapWrap').classList.remove('has-detail'); contextLayer.clearLayers(); render(); };
  const main = $('.gallery .main', el);
  let cur = 0;
  el.querySelectorAll('.strip div').forEach((d) => (d.onclick = () => {
    cur = +d.dataset.i; main.style.backgroundImage = `url('${imgs[cur]}')`;
    el.querySelectorAll('.strip div').forEach((x) => x.classList.toggle('on', x === d));
  }));
  if (main) main.onclick = () => lightbox(imgs, cur);
  el.querySelector('[data-weights]')?.addEventListener('click', openWeights);
  if (!owner) return; // návštěvník jen prohlíží
  $('#d_ai')?.addEventListener('click', () => toggleAi(l));
  el.querySelectorAll('[data-land]').forEach((s) => (s.onchange = () => patch(l, { land: { ...(l.land || {}), [s.dataset.land]: s.value || null } }, true)));
  el.querySelectorAll('.rate button').forEach((b) => (b.onclick = () => patch(l, { rating: +b.dataset.r === l.rating ? 0 : +b.dataset.r })));
  $('#d_status').onchange = (e) => patch(l, { status: e.target.value });
  $('#d_note').onchange = (e) => patch(l, { note: e.target.value }, true);
  el.querySelectorAll('.feat').forEach((f) => (f.onclick = () => {
    const v = l.features[f.dataset.k];
    const next = yes(v) ? false : v === false || NO.includes(v) ? null : true;
    patch(l, { features: { [f.dataset.k]: next } });
  }));
  $('.more', el)?.addEventListener('click', (e) => { $('.desc', el).classList.add('open'); e.target.remove(); });
  $('#d_pick').onclick = () => startPick(l);
  $('#d_regeo')?.addEventListener('click', () => patch(l, { geo: { ...l.geo, status: 'pending' } }, true));
  $('#d_refresh').onclick = async (e) => {
    e.target.disabled = true; e.target.innerHTML = '<span class="spin"></span> Načítám…';
    try { const d = await scrapeListing(l.url); upsert(await call('update', { id: l.id, patch: { ...d, refreshed: true, geo: { ...l.geo, status: 'pending' } } })); toast('Inzerát aktualizován, okolí se přepočítává'); }
    catch (err) { toast(err.message, true); render(); }
  };
  $('#d_delete').onclick = () => removeListing(l);
}
async function patch(l, body, quiet) {
  try {
    const n = await call('update', { id: l.id, patch: body });
    upsert(n);
    if (!quiet && 'status' in body) toast('Stav uložen', false, 1500);
  } catch (e) { toast(e.message, true); }
}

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
    toast(err.message, true, 6000);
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
async function loadReach() {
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
$('#r_on').onchange = (e) => { state.reach.on = e.target.checked; persist(); drawReach(); };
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
  return `<div class="ai-box"><h4>AI rozbor <span class="hint">${new Date(a.at).toLocaleDateString('cs')}</span>${btn}</h4>${aiBlock(a)}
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
    L.marker([c.lat, c.lng], { icon: L.divIcon({ className: '', html: `<div class="pin ${kindOf(fake)}">${fmtPinPrice(c)}</div>`, iconSize: [0, 0] }) }).addTo(S.map);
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
    if (action === 'save') { upsert(r); toast(`Uloženo na mapu${r.geo?.status === 'pending' ? ' – analyzuji okolí' : ''}`, false, 1800); }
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
load().then(() => {
  loadReach();
  const pts = listings.filter((l) => l.lat).map((l) => [l.lat, l.lng]);
  if (pts.length) map.fitBounds(pts, { padding: [60, 60], maxZoom: 13 });
});
