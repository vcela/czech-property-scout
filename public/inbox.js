// Třídírna: převod výsledků starého hlídače pozemků (mobilheim/data.json) na kandidáty k roztřídění.
// Nový hlídač (Claude, viz hlidac/HLIDAC.md) posílá kandidáty rovnou v tomto formátu na api.php?a=ingest.
// Běží v prohlížeči i v Node (test.js).
(function (root) {
  const LEGAL = { ok: 'ok', mobil: 'mobil', 'omezeně': 'omezeně', ne: 'ne' };

  function fromWatcher(d) {
    if (!d || d.kind === 'tip' || !d.url) return null; // tipy (kempy bez inzerátu) nejsou konkrétní nabídky
    const rent = d.kind === 'pronájem';
    const parts = [d.use && d.use[0].toUpperCase() + d.use.slice(1), d.utilities && `Sítě: ${d.utilities}`, d.waterNote && `Voda: ${d.waterNote}`,
      d.floodNote && `Záplavy (odhad hlídače): ${d.floodNote}`, d.roadNote && `Okolí: ${d.roadNote}`, d.infraNote && `Plány: ${d.infraNote}`];
    return {
      url: d.url,
      title: d.title,
      category: 'Pozemek' + (rent ? ' – pronájem' : ''),
      deal: rent ? 'pronájem' : 'prodej',
      price: (rent ? d.rentMonth : d.buy) || null,
      priceText: d.price || '',
      landArea: d.area || null,
      address: [d.place, d.okres && `okres ${d.okres}`].filter(Boolean).join(', '),
      city: d.place,
      lat: d.lat, lng: d.lon,
      locPrecision: 'střed obce (hlídač)',
      description: parts.filter(Boolean).join('.\n') + '.',
      source: d.src || 'hlídač',
      foundAt: d.seen,
      land: {
        zoning: LEGAL[d.legal] || null, view: d.water || null, waterNote: d.waterNote || '', use: d.use || '', utilities: d.utilities || '',
        road: d.road ?? null, roadNote: d.roadNote || '', rail: !!d.railClose, infra: d.infra || 0, infraNote: d.infra ? d.infraNote : '',
        flood: d.flood ?? null, floodNote: d.floodNote || '', praha: d.praha ?? null, plzen: d.plzen ?? null,
      },
    };
  }

  // seznam kandidátů z libovolného podporovaného JSON (pole z hlídače nebo {candidates:[…]})
  const parse = (json) => (Array.isArray(json) ? json : json?.candidates || [])
    .map((d) => (d && 'kind' in d && 'legal' in d ? fromWatcher(d) : d)).filter((d) => d?.url);

  const api = { fromWatcher, parse };
  if (typeof module !== 'undefined') module.exports = api; else root.Inbox = api;
})(this);
