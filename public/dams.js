// Přehrady: vzdálenost nemovitosti ke břehu a silueta nádrže. Obrysy jsou v nadrze.json (VÚV T.G.M., doplněno z OpenStreetMap).
// Počítá se v prohlížeči při načtení, takže platí i pro dříve uložené inzeráty. Běží i v Node (test.js).
(function (root) {
  const { nearestOnLine, projector } = root.Geo || require('./geo');

  function inside(lat, lng, ring) {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = ring[i], [d, e] = ring[j];
      if (a > lat !== d > lat && lng < ((e - b) * (lat - a)) / (d - a) + b) c = !c;
    }
    return c;
  }
  const box = (d) => (d.box ||= d.rings.flat().reduce((b, [a, c]) => [Math.min(b[0], a), Math.min(b[1], c), Math.max(b[2], a), Math.max(b[3], c)], [90, 180, -90, -180]));

  // přehrady do maxM metrů vzdušnou čarou ke břehu, nejbližší první
  function near(lat, lng, dams, maxM = 20000) {
    const dLat = maxM / 110540, dLng = maxM / (Math.cos((lat * Math.PI) / 180) * 111320), pr = projector(lat, lng), out = [];
    for (const d of dams) {
      const b = box(d);
      if (lat < b[0] - dLat || lat > b[2] + dLat || lng < b[1] - dLng || lng > b[3] + dLng) continue;
      let best = { dist: Infinity, at: null };
      for (const r of d.rings) {
        const n = inside(lat, lng, r) ? { dist: 0, at: [lat, lng] } : nearestOnLine(pr, r);
        if (n.dist < best.dist) best = n;
      }
      if (best.dist <= maxM) out.push({ id: d.id, name: d.name, drink: !!d.drink, dist: Math.round(best.dist), at: best.at });
    }
    return out.sort((a, b) => a.dist - b.dist);
  }

  // silueta nádrže jako SVG path vycentrovaná ve čtverci size × size
  function shape(d, size = 64, pad = 3) {
    const [s, w, n, e] = box(d), k = Math.cos((((s + n) / 2) * Math.PI) / 180);
    const W = (e - w) * k, H = n - s, z = (size - 2 * pad) / Math.max(W, H);
    const ox = (size - W * z) / 2, oy = (size - H * z) / 2;
    return d.rings.map((r) => 'M' + r.map(([a, c]) => `${(ox + (c - w) * k * z).toFixed(1)} ${(oy + (n - a) * z).toFixed(1)}`).filter((p, i, all) => p !== all[i - 1]).join('L') + 'Z').join('');
  }

  const api = { near, shape, box, inside };
  if (typeof module !== 'undefined') module.exports = api; else root.Dams = api;
})(this);
