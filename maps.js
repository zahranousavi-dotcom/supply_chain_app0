// ===== نقشه: خیابانی (OpenStreetMap) و در صورت نبودن اینترنت، نقشه‌ی آفلاین SVG =====
// spec = { points:[{name,lat,lon,kind:'fac'|'mkt',color,ring,label}], lines:[{a:[lat,lon],b:[lat,lon],color,weight,dash,popup}] }
const US_OUTLINE = [[48.4,-124.7],[46.2,-124.0],[42.0,-124.4],[40.4,-124.4],[37.8,-122.5],[36.6,-121.9],[34.5,-120.5],[34.0,-118.5],[32.5,-117.1],[32.7,-114.7],[31.3,-111.1],[31.3,-108.2],[31.8,-106.5],[29.8,-104.4],[29.0,-103.1],[29.8,-101.4],[27.5,-99.5],[25.9,-97.2],[27.8,-97.4],[29.3,-94.8],[29.6,-93.8],[29.1,-90.2],[30.2,-88.8],[30.3,-87.5],[29.7,-85.4],[29.1,-83.0],[27.8,-82.7],[26.0,-81.7],[25.2,-80.9],[25.8,-80.1],[28.4,-80.6],[30.3,-81.4],[32.0,-80.9],[33.8,-78.0],[35.2,-75.5],[36.9,-76.0],[38.3,-75.1],[39.4,-74.4],[40.5,-74.0],[41.0,-72.0],[41.7,-70.0],[42.7,-70.7],[43.7,-70.2],[44.8,-66.95],[47.4,-68.3],[47.3,-69.2],[45.0,-71.5],[45.0,-74.7],[44.1,-76.3],[43.6,-79.0],[42.9,-79.0],[42.3,-83.1],[43.6,-82.5],[45.8,-84.7],[46.5,-84.4],[46.6,-87.4],[47.4,-88.0],[46.8,-90.7],[48.0,-89.6],[49.0,-95.15],[49.0,-123.0]];
const CITIES = [['سیاتل',47.6,-122.3],['سان‌فرانسیسکو',37.8,-122.4],['لس‌آنجلس',34.05,-118.25],['فینیکس',33.45,-112.07],['دنور',39.74,-104.99],['دالاس',32.78,-96.8],['هیوستون',29.76,-95.37],['مینیاپولیس',44.98,-93.27],['سنت‌لوئیس',38.63,-90.2],['شیکاگو',41.88,-87.63],['دیترویت',42.33,-83.05],['آتلانتا',33.75,-84.39],['میامی',25.76,-80.19],['واشنگتن',38.9,-77.04],['نیویورک',40.71,-74.0],['بوستون',42.36,-71.06]];

function svgMap(el, spec) {
  const W = 760, H = 460, pd = 16, k = Math.cos(38 * Math.PI / 180);
  const all = US_OUTLINE.concat(spec.points.map(p => [p.lat, p.lon]));
  const la = all.map(p => p[0]), lo = all.map(p => p[1]);
  const a0 = Math.min(...la), a1 = Math.max(...la), o0 = Math.min(...lo), o1 = Math.max(...lo);
  const sc = Math.min((W - 2 * pd) / ((o1 - o0) * k), (H - 2 * pd) / (a1 - a0));
  const X = lon => pd + (lon - o0) * k * sc, Y = lat => H - pd - (lat - a0) * sc;
  let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:100%;background:#dbe7f3">`;
  s += `<polygon points="${US_OUTLINE.map(p => X(p[1]).toFixed(1) + ',' + Y(p[0]).toFixed(1)).join(' ')}" fill="#f3efe6" stroke="#8a8a80" stroke-width="1.2"/>`;
  CITIES.forEach(c => s += `<circle cx="${X(c[2])}" cy="${Y(c[1])}" r="2.5" fill="#6b6b66"/><text x="${X(c[2]) + 5}" y="${Y(c[1]) + 3}" font-size="9" fill="#6b6b66">${c[0]}</text>`);
  (spec.lines || []).forEach(l => s += `<line x1="${X(l.a[1])}" y1="${Y(l.a[0])}" x2="${X(l.b[1])}" y2="${Y(l.b[0])}" stroke="${l.color}" stroke-width="${l.weight}" stroke-opacity=".85" ${l.dash ? 'stroke-dasharray="6 5"' : ''}><title>${l.popup || ''}</title></line>`);
  spec.points.forEach(p => {
    const x = X(p.lon), y = Y(p.lat);
    s += p.kind === 'mkt' ? `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="#c62828" stroke="#fff" stroke-width="1.5"/>`
      : `<circle cx="${x}" cy="${y}" r="8" fill="${p.color || '#14213d'}" stroke="${p.ring || '#fff'}" stroke-width="${p.ring ? 4 : 2}"/>`;
    s += `<text x="${x + 10}" y="${y - 8}" font-size="11" font-weight="bold" fill="#14213d" stroke="#fff" stroke-width="3" paint-order="stroke">${p.label || p.name}</text>`;
  });
  el.innerHTML = s + `<text x="8" y="${H - 6}" font-size="9" fill="#6b6b66">نقشه‌ی آفلاین (بدون اینترنت)</text></svg>`;
}

function renderMap(elId, spec) {
  const el = document.getElementById(elId);
  const fallback = () => { svgMap(el, spec); return { remove() { el.innerHTML = ''; } }; };
  if (typeof L === 'undefined') return fallback();
  const map = L.map(el); let ok = 0, bad = 0, done = false;
  const swap = () => { if (done) return; done = true; try { map.remove(); } catch (e) {} svgMap(el, spec); };
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  tiles.on('tileload', () => { ok++; });
  tiles.on('tileerror', () => { bad++; if (bad >= 4 && ok === 0) swap(); });
  setTimeout(() => { if (ok === 0) swap(); }, 7000);        // اگر بعد از ۷ ثانیه هیچ کاشی نیامد، نقشه‌ی آفلاین
  const pts = spec.points.map(p => [p.lat, p.lon]);
  (spec.lines || []).forEach(l => L.polyline([l.a, l.b], { color: l.color, weight: l.weight, opacity: .85, dashArray: l.dash ? '6 6' : null }).addTo(map).bindPopup(l.popup || ''));
  spec.points.forEach(p => {
    const lay = p.kind === 'mkt'
      ? L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: '<div class="sq"></div>', iconSize: [12, 12] }) })
      : L.circleMarker([p.lat, p.lon], { radius: 8, color: p.ring || '#fff', weight: p.ring ? 4 : 2, fillColor: p.color || '#14213d', fillOpacity: 1 });
    lay.addTo(map).bindTooltip(p.label || p.name, { permanent: true, direction: p.kind === 'mkt' ? 'top' : 'bottom', className: 'lbl' });
  });
  map.fitBounds(L.latLngBounds(pts).pad(0.2));
  return map;
}
