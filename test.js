// node test.js  – rychlá kontrola výpočtů a rozpoznání vlastností (bez sítě)
const assert = require('assert');
const { nearestOnLine, projector, haversineKm } = require('./public/geo');
const { detectFeatures } = require('./public/scrape');

// vzdálenost bodu od úsečky: úsečka 0,01° východně (~716 m na 50° s.š.)
const pr = projector(50, 14);
const n = nearestOnLine(pr, [[49.99, 14.01], [50.01, 14.01]]);
assert(Math.abs(n.dist - 716) < 5, 'vzdálenost k úsečce ' + n.dist);
assert(Math.abs(n.at[0] - 50) < 1e-6, 'nejbližší bod');
assert(Math.abs(haversineKm([50.0833, 14.4213], [49.7475, 13.3776]) - 83) < 2, 'Praha–Plzeň vzdušně');

const base = { title: 'Prodej chaty 40 m²', category: '', landArea: null, params: { water: [], electricity: [], sewer: [], gas: [], heating: [] } };
const f1 = detectFeatures({ ...base, description: 'Chata stojí na pronajatém pozemku. Voda ze studny, elektřina 230V. Bez garáže.' });
assert.equal(f1.type, 'Chata');
assert.equal(f1.ownLand, false);
assert.equal(f1.ownWater, true);
assert.equal(f1.electricity, 'ano');
assert.equal(f1.garage, false);
const f2 = detectFeatures({ ...base, title: 'Prodej chalupy', landArea: 900, description: 'Obecní vodovod, kanalizace, garáž pro 2 auta.', params: { ...base.params, garage: null } });
assert.equal(f2.type, 'Chalupa');
assert.equal(f2.ownLand, true);
assert.equal(f2.water, 'vodovod');
assert.equal(f2.sewer, 'kanalizace');
assert.equal(f2.garage, true);
assert.equal(detectFeatures({ ...base, area: 43, landArea: 26, description: 'Chata u řeky.' }).ownLand, 'jen pod stavbou');
assert.equal(detectFeatures({ ...base, area: 43, landArea: 600, description: 'Chata u řeky.' }).ownLand, true);
assert.equal(detectFeatures({ ...base, area: 51, landArea: 51, description: 'Chata na pronajatém obecním pozemku.' }).ownLand, false);
// automatické hodnocení: ideál vs. záplavy + pronájem
const score = require('./public/score');
const ideal = { area: 150, landArea: 1600, features: { ownLand: true, electricity: 'ano', water: 'vodovod', garage: true },
  geo: { water: { nearest: { kind: 'řeka', dist: 150 }, river: { name: 'Berounka', dist: 150 } }, flood: { inside: [], near200: [] },
    transit: { praha: { train: { total: 40 } }, plzen: { bus: { total: 55 } } }, drive: { praha: { min: 25 }, plzen: { min: 28 } },
    train: { name: 'X', dist: 800 }, bus: { name: 'Y', dist: 200 }, shops: [{ name: 'Lidl', dist: 1500 }],
    signal: { tm: { '4g': 5, '5g': 3 }, o2: { '4g': 2, '5g': 0 }, vf: { '4g': 0, '5g': 0 } } } };
assert.equal(score(ideal).total, 100);
const bad = JSON.parse(JSON.stringify(ideal)); bad.geo.flood.inside = ['Q5', 'Q100']; bad.features.ownLand = false;
{ const r = score(bad), lost = 25 + 10 + 10; assert.equal(r.total, Math.round(((r.maxPos - lost) / r.maxPos) * 100)); }
// malá chata 13 m² dostane za velikost 0 bodů, 60 m² zhruba polovinu
const tiny = JSON.parse(JSON.stringify(ideal)); tiny.area = 13;
assert.equal(score(tiny).rows.find((x) => x.key === 'size').pts, 0);
assert(score(tiny).total < score(ideal).total - 10, 'malá stavba výrazně níž');
assert.equal(score(ideal, { water: 0, river: 0 }).total, 100); // váhy: bez vody pořád ideál
assert.equal(score({}).total, 0);
// bez signálu u všech operátorů → 0 bodů za signál
{ const ns = JSON.parse(JSON.stringify(ideal)); ns.geo.signal = { tm: { '4g': 0 }, o2: { '4g': 0 }, vf: { '4g': 0 } }; assert.equal(score(ns).rows.find((x) => x.key === 'signal').pts, 0); }

// typy a pronájem: kategorie má přednost před titulkem
assert.equal(detectFeatures({ ...base, category: 'Pozemky / Zahrada', title: 'Zahrada s chatou ve svahu' }).type, 'Chata');
assert.equal(detectFeatures({ ...base, category: 'Pozemek', title: 'Rekreační pozemek 1 096 m²' }).type, 'Pozemek');
assert.equal(detectFeatures({ ...base, category: 'OTHERS_HUT', title: 'Prodej 30 m²' }).type, 'Chata');
assert.equal(detectFeatures({ ...base, category: 'LAND_HOUSING', title: 'Prodej' }).type, 'Pozemek');
assert.equal(detectFeatures({ ...base, category: 'Byty / 2+kk', title: 'x' }).type, 'Byt');
assert.equal(detectFeatures({ ...base, url: 'https://www.sreality.cz/detail/pronajem/pozemek/zahrada/x/1' }).deal, 'pronájem');
assert.equal(detectFeatures(base).deal, 'prodej');
// pozemky: hodnotí se územní plán, výhled a klid, ne užitná plocha ani garáž
const plot = { landArea: 1600, land: { zoning: 'ok', view: 'výhled', road: 0, rail: false },
  features: { type: 'Pozemek', electricity: 'ano', water: 'studna' }, geo: ideal.geo };
assert.equal(score(plot).total, 100);
assert(!score(plot).rows.some((r) => ['size', 'garage', 'land'].includes(r.key)), 'u pozemku nejsou domovní kritéria');
const meadow = JSON.parse(JSON.stringify(plot)); meadow.land.zoning = 'ne'; meadow.land.infra = 1;
assert(score(meadow).total <= score(plot).total - 30, 'nezastavitelná louka u koridoru výrazně níž');
assert.equal(score(ideal).total, 100, 'domy beze změny');
// hlídač: převod starého formátu, tipy bez inzerátu se přeskočí
const Inbox = require('./public/inbox');
const w = Inbox.fromWatcher({ id: 'ID01', kind: 'pronájem', title: 'Pronájem pozemku', place: 'Županovice', okres: 'Příbram', lat: 49.7, lon: 14.3, area: 1057,
  price: '5 000 Kč/měs.', rentMonth: 5000, buy: 0, use: 'lze umístit karavan', legal: 'mobil', water: 'výhled', waterNote: 'Slapy', utilities: 'elektřina',
  praha: 55, plzen: 85, road: 0.1, roadNote: '', railClose: false, infra: 0, infraNote: 'žádný', url: 'https://reality.idnes.cz/x', src: 'iDNES', seen: '2026-11-25', flood: 0.2, floodNote: '' });
assert.equal(w.deal, 'pronájem'); assert.equal(w.price, 5000); assert.equal(w.lng, 14.3); assert.equal(w.land.zoning, 'mobil'); assert.equal(w.land.infraNote, '');
assert.equal(detectFeatures({ ...w, params: {} }).type, 'Pozemek');
assert.equal(Inbox.parse([{ kind: 'tip', legal: 'omezeně', url: 'https://x.cz' }, { url: 'https://y.cz/a', title: 'nový formát' }]).length, 1);
// přehrady: vzdálenost ke břehu, bod na hladině = 0, daleko od vody nic
const Dams = require('./public/dams');
const nadrze = require('./public/nadrze.json');
{ const d = Dams.near(49.70779, 14.29871, nadrze); assert.equal(d[0].id, 'slapy'); assert(Math.abs(d[0].dist - 216) < 25, 'Županovice–Slapy ' + d[0].dist); }
assert.equal(Dams.near(49.79, 13.12, [{ id: 'x', name: 'x', rings: [[[49.78, 13.11], [49.8, 13.11], [49.8, 13.13], [49.78, 13.13], [49.78, 13.11]]] }])[0].dist, 0);
assert.equal(Dams.near(50.0833, 14.4213, nadrze, 3000).length, 0);
assert.equal(new Set(nadrze.map((d) => d.id)).size, nadrze.length, 'id přehrad jsou jedinečná');
assert(nadrze.every((d) => d.rings.length && d.ha > 5 && /^M[\d.]/.test(Dams.shape(d))), 'každá přehrada má obrys');
// přehrada má výchozí váhu 0: body se nezmění, dokud si ji uživatel nezapne
{ const byDam = { ...ideal, dams: [{ name: 'Slapy', dist: 100 }] }; assert.equal(score(byDam).total, 100); assert(!score(byDam).rows.some((x) => x.key === 'dam'));
  assert.equal(score(byDam, { dam: 20 }).rows.find((x) => x.key === 'dam').pts, 20); assert.equal(score({ ...ideal, dams: [] }, { dam: 20 }).rows.find((x) => x.key === 'dam').pts, 0); }
console.log('OK – všechny kontroly prošly');
