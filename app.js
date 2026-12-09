// ===== داده‌ی پیش‌فرض (صفحه ۹ مقاله) =====
const PAPER = {
  fac: [['A1','A',55,41.80,-85.42],['A2','A',28,39.96,-83.00],['A3','A',28,32.88,-111.76],
        ['M1','M',43,37.98,-87.57],['M2','M',43,42.81,-86.02],['P1','P',21,44.63,-73.11],
        ['P2','P',21,40.12,-84.35],['P3','P',36,44.81,-91.50],['O1','O',3,'','',1]],
  mkt: [['MW',57.076,42.32,-92.73],['NE',47.329,42.51,-73.06],['NW',13.001,45.14,-114.56],
        ['SE',78.549,35.25,-83.21],['SW',78.784,36.33,-108.46]],
  share: {A:.4, M:.31, P:.28, O:.01},
  p: {alpha:.1, theta:.1, w:1, c:5, kappa:1.5, truckMile:2.44, truckLb:43000, lost:20, bigM:100, allowLost:0, protect:''}
};
const PL = {
  alpha: 'α : کاهش ظرفیت (کسری از کل تقاضا)', theta: 'θ : سقف اضافه‌کاری (کسری از ظرفیت)',
  w: 'w : تعداد کارخانه‌های اختلال‌خورده', c: 'هزینه تولید عادی c (دلار/پوند)',
  kappa: 'ضریب هزینه اضافه‌کاری κ', truckMile: 'هزینه کامیون (دلار/مایل)',
  truckLb: 'ظرفیت کامیون (پوند)', lost: 'هزینه فروش از دست رفته (دلار/پوند)', bigM: 'عدد بزرگ M در قید Y ≤ M·S'
};
let SH = {};
const $ = id => { const e = document.getElementById(id); if (!e) throw new Error('در index.html عنصری با id="' + id + '" پیدا نشد (احتمالاً خطی را پاک کرده‌اید). index.html را از نسخه‌ی کامل جایگزین کنید.'); return e; };
const inp = (v, t = 'text', a = '') => `<input type="${t}" value="${v}" ${a} step="any">`;

// ===== ساخت فرم =====
function load(P) {
  SH = { ...P.share };
  $('tf').innerHTML = '<tr><th>نام</th><th>شرکت</th><th>ظرفیت</th><th>عرض جغرافیایی</th><th>طول جغرافیایی</th><th>واردات</th><th></th></tr>';
  $('tm').innerHTML = '<tr><th>نام</th><th>تقاضا</th><th>عرض جغرافیایی</th><th>طول جغرافیایی</th><th></th></tr>';
  P.fac.forEach(f => addF(f)); P.mkt.forEach(m => addM(m));
  $('pp').innerHTML = Object.keys(PL).map(k => `<div><label>${PL[k]}</label>${inp(P.p[k], 'number', 'data-k="' + k + '"')}</div>`).join('') +
    `<div><label>مجاز بودن فروش از دست رفته</label><input type="checkbox" id="al" ${P.p.allowLost ? 'checked' : ''}></div>` +
    `<div><label>کارخانه‌های محافظت‌شده (با ویرگول)</label>${inp(P.p.protect, 'text', 'id="pr"')}</div>`;
  shares(); $('out').innerHTML = '';
}
function addF(f = ['F' + $('tf').rows.length, 'A', 50, 40, -90, 0]) {
  const r = $('tf').insertRow();
  r.innerHTML = `<td>${inp(f[0])}</td><td>${inp(f[1], 'text', 'onchange="shares()"')}</td><td>${inp(f[2], 'number')}</td><td>${inp(f[3], 'number')}</td><td>${inp(f[4], 'number')}</td><td><input type="checkbox" ${f[5] ? 'checked' : ''}></td><td><button onclick="this.closest('tr').remove();shares()">✕</button></td>`;
}
function addM(m = ['M' + $('tm').rows.length, 10, 40, -90]) {
  const r = $('tm').insertRow();
  r.innerHTML = `<td>${inp(m[0])}</td><td>${inp(m[1], 'number')}</td><td>${inp(m[2], 'number')}</td><td>${inp(m[3], 'number')}</td><td><button onclick="this.closest('tr').remove()">✕</button></td>`;
}
function shares() {
  [...document.querySelectorAll('#sh input')].forEach(i => SH[i.dataset.co] = +i.value);
  const cs = [...new Set([...$('tf').rows].slice(1).map(r => r.cells[1].firstChild.value))];
  $('sh').innerHTML = cs.map(c => `<div><label>شرکت ${c}</label>${inp(SH[c] ?? 0, 'number', 'data-co="' + c + '"')}</div>`).join('');
}

// ===== خواندن ورودی‌ها =====
function read() {
  shares();
  const rows = t => [...$(t).rows].slice(1).map(r => [...r.cells].map(c => c.firstChild));
  const fac = rows('tf').map(c => ({ name: c[0].value.trim(), co: c[1].value.trim(), cap: +c[2].value, lat: +c[3].value, lon: +c[4].value, imp: c[5].checked }));
  const mkt = rows('tm').map(c => ({ name: c[0].value.trim(), dem: +c[1].value, lat: +c[2].value, lon: +c[3].value }));
  const p = {}; document.querySelectorAll('#pp input[data-k]').forEach(i => p[i.dataset.k] = +i.value);
  const share = {}; document.querySelectorAll('#sh input').forEach(i => share[i.dataset.co] = +i.value);
  return { fac, mkt, share, p, allowLost: $('al').checked, protect: $('pr').value.split(',').map(s => s.trim()).filter(Boolean) };
}

// ===== نقشه‌ی خیابانی (Leaflet + Esri) =====
let MAPS = [];
function drawMap(elId, d, F, S, E) {
  const pts = [], lines = [], pos = {};
  d.fac.filter(f => !f.imp).forEach(f => { pos[f.name] = [f.lat, f.lon]; });
  d.mkt.forEach(m => { pos[m.name] = [m.lat, m.lon]; });
  const mx = Math.max(...Object.values(F.cur), 1e-9);
  d.fac.filter(f => !f.imp).forEach(f => d.mkt.forEach(m => {
    const k = f.name + '|' + m.name, v = F.cur[k] || 0; if (v < 1e-4) return;
    const dl = F.base ? v - (F.base[k] || 0) : 0;
    lines.push({ a: pos[f.name], b: pos[m.name], weight: 1 + v / mx * 7, dash: F.base && dl < -0.05,
      color: !F.base ? '#7a1230' : dl > 0.05 ? '#ff9800' : dl < -0.05 ? '#00acc1' : '#455a64', popup: `${f.name} → ${m.name}: ${v.toFixed(3)}` });
  }));
  d.mkt.forEach(m => pts.push({ name: m.name, lat: m.lat, lon: m.lon, kind: 'mkt', label: m.name + ' (تقاضا ' + m.dem + ')' }));
  d.fac.filter(f => !f.imp).forEach(f => {
    const dis = S && S[f.name] > 1e-6, ot = E && E[f.name] > 1e-3;
    pts.push({ name: f.name, lat: f.lat, lon: f.lon, kind: 'fac', color: '#14213d', ring: dis ? '#e53935' : null,
      label: f.name + (dis ? ' ✖ ' + (S[f.name] * 100).toFixed(0) + '٪ از دست رفته' : '') + (ot ? ' ⏱ +' + E[f.name].toFixed(1) : '') });
  });
  MAPS.push(renderMap(elId, { points: pts, lines }));
}

// ===== محاسبه و نمایش =====
const n3 = x => (+x).toFixed(3);
function calc() {
  const d = read(), o = $('out'); let err = '';
  if (!d.fac.length || !d.mkt.length) err = 'حداقل یک کارخانه و یک بازار لازم است.';
  if (new Set(d.fac.map(f => f.name)).size < d.fac.length || new Set(d.mkt.map(f => f.name)).size < d.mkt.length) err = 'نام‌ها باید یکتا باشند.';
  const ss = Object.values(d.share).reduce((a, b) => a + b, 0);
  if (Math.abs(ss - 1) > 1e-6) err = 'مجموع سهم بازارها ' + ss.toFixed(4) + ' است و باید ۱ باشد.';
  if (d.fac.some(f => !f.imp && (isNaN(f.lat) || isNaN(f.lon)))) err = 'هر کارخانه‌ی غیرواردات به عرض و طول جغرافیایی نیاز دارد.';
  if (err) { o.innerHTML = '<div class="card err">' + err + '</div>'; return; }
  o.innerHTML = '<div class="card">در حال محاسبه…</div>';
  setTimeout(() => {
    try {
      MAPS.forEach(m => m.remove()); MAPS = [];
      const M = prep(d), pre = prdm(M);
      if (!pre) { o.innerHTML = '<div class="card err">مدل قبل از اختلال شدنی نیست: با این سهم بازارها ظرفیت‌ها تقاضا را تأمین نمی‌کنند.</div>'; return; }
      const P = d.p, r = attack(M, P.alpha, P.theta, Math.round(P.w), d.allowLost, d.protect);
      if (!r) { o.innerHTML = '<div class="card err">اختلال شدنی وجود ندارد: با این θ و w، اضافه‌کاری کارخانه‌های سالم نمی‌تواند افت ظرفیت را جبران کند (مثل α=0.2 و θ≤0.2 در مقاله). θ یا w را بیشتر کنید، α را کمتر کنید، یا فروش از دست رفته را مجاز کنید.</div>'; return; }
      const rho = resil(r.total, pre.total, P.alpha);
      const ot = Object.values(r.E).reduce((a, b) => a + b, 0), lost = Object.values(r.L).reduce((a, b) => a + b, 0);
      const shp = F => Object.entries(F).reduce((s, [k, v]) => s + v * M.ship(...k.split('|')), 0);
      let h = `<div class="card"><h2>نتیجه</h2><div class="k">
        <div><b>${n3(pre.total)}</b><span>هزینه قبل از اختلال</span></div>
        <div><b>${n3(r.total)}</b><span>هزینه در بدترین اختلال</span></div>
        <div><b>${((r.total / pre.total - 1) * 100).toFixed(2)}٪</b><span>افزایش هزینه</span></div>
        <div><b>${rho.toFixed(3)}</b><span>تاب‌آوری ρ (۱ = بهترین)</span></div>
        <div><b>${n3(ot)}</b><span>کل اضافه‌کاری</span></div>
        <div><b>${n3(lost)}</b><span>فروش از دست رفته</span></div></div></div>`;
      h += `<div class="card"><h2>کارخانه‌ها</h2><div class="sc"><table><tr><th>کارخانه</th><th>ظرفیت</th><th>ظرفیت از دست رفته (S)</th><th>اضافه‌کاری (E)</th><th>ارسال</th></tr>`;
      M.I.forEach(i => { const sh = M.J.reduce((s, j) => s + r.F[i + '|' + j], 0);
        h += `<tr><td>${i}</td><td>${M.cap[i]}</td><td>${r.S[i] ? (r.S[i] * 100).toFixed(2) + '٪' : '–'}</td><td>${r.E[i] ? n3(r.E[i]) : '–'}</td><td>${n3(sh)}</td></tr>`; });
      h += `</table></div><p class="s">هزینه حمل: ${n3(shp(pre.F))} قبل ← ${n3(shp(r.F))} بعد. کارخانه‌ی اختلال‌خورده: ${Object.keys(r.S).join('، ')}.</p></div>`;
      const fm = (F) => `<table class="tb"><tr><th>کارخانه</th>${M.J.map(j => '<th>' + j + '</th>').join('')}</tr>${M.I.map(i => '<tr><td>' + i + '</td>' + M.J.map(j => '<td>' + n3(F[i + '|' + j]) + '</td>').join('') + '</tr>').join('')}</table>`;
      h += `<div class="card"><h2>جریان حمل (کارخانه ← بازار)</h2><div class="maps"><div><div class="mt">قبل از اختلال</div><div class="sc">${fm(pre.F)}</div></div><div><div class="mt">بعد از اختلال</div><div class="sc">${fm(r.F)}</div></div></div></div>`;
      h += `<div class="card"><h2>نقشه</h2><div class="maps">
        <div><div class="mt">قبل از اختلال</div><div id="m1" class="map"></div></div>
        <div><div class="mt">بعد از اختلال</div><div id="m2" class="map"></div></div></div>
        <p class="s">ضخامت خط ∝ مقدار حمل. بعد از اختلال: نارنجی = افزایش، آبی خط‌چین = کاهش، خاکستری = تقریباً ثابت. دایره‌ی قرمز = کارخانه‌ی اختلال‌خورده. مربع قرمز = بازار. روی هر خط کلیک کنید تا مقدار را ببینید.</p></div>`;
      o.innerHTML = h;
      drawMap('m1', d, { cur: pre.F }, null, null);
      drawMap('m2', d, { cur: r.F, base: pre.F }, r.S, r.E);
    } catch (e) { o.innerHTML = '<div class="card err">خطا: ' + e.message + '</div>'; }
  }, 20);
}
load(PAPER);
