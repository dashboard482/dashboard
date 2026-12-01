// Caro/barato de todos los activos: índice 0-100 solo con el PRECIO (no mira beneficios ni valoración).
// Usa las velas guardadas en historico/ (semanal 5 años; si falta, diario). Salida: caro_barato.json
const fs = require('fs');
const html = fs.readFileSync('formaciones.html', 'utf8');
const lista = JSON.parse(html.match(/var LISTA=(\[\[[\s\S]*?\]\]);/)[1]);
const nombre = s => s.replace(/[^A-Za-z0-9]+/g, '_');

function leer(pref, sym) {
  const f = `historico/${pref}_${nombre(sym)}.json`;
  if (!fs.existsSync(f)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!j || !j.b || j.b.length < 30) return null;
    const b = j.b.map(x => x.slice());
    const P = j.p > 0 ? j.p : b[b.length - 1][4];
    b[b.length - 1][4] = P;
    return { b, P };
  } catch (e) { return null; }
}
const media = (a, n) => { let s = 0; for (let i = a.length - n; i < a.length; i++) s += a[i]; return s / n; };
function rsi(c, n) {
  if (c.length < n + 1) return null;
  let g = 0, p = 0;
  for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d >= 0) g += d; else p -= d; }
  g /= n; p /= n;
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (n - 1) + (d > 0 ? d : 0)) / n;
    p = (p * (n - 1) + (d < 0 ? -d : 0)) / n;
  }
  return p === 0 ? 100 : 100 - 100 / (1 + g / p);
}
// % de valores históricos que están por debajo (o iguales) del actual -> 0..100
const pct = (arr, v) => 100 * arr.filter(x => x <= v).length / arr.length;

const out = [];
for (const [sym, nom, grp] of lista) {
  const w = leer('w', sym);
  const d = leer('d', sym);
  const base = w && w.b.length >= 52 ? w : null;
  if (!base) continue;
  const b = base.b, P = base.P;
  const c = b.map(x => x[4]);
  c[c.length - 1] = P;
  const n = c.length;
  // 1) Estiramiento: distancia del precio a su media de 200 días (diario si lo hay, si no 40 semanas)
  let ratioHoy, hist = [];
  const per = 40;
  for (let i = per - 1; i < n; i++) {
    let s = 0; for (let k = i - per + 1; k <= i; k++) s += c[k];
    hist.push(c[i] / (s / per) - 1);
  }
  let sma = null;
  if (d && d.b.length >= 200) {
    const dc = d.b.map(x => x[4]); dc[dc.length - 1] = d.P;
    sma = P / media(dc, 200) - 1;
  } else sma = hist[hist.length - 1];
  const sEst = hist.length >= 10 ? pct(hist, sma) : 50;
  // 2) RSI semanal de 14
  const r = rsi(c, 14);
  const sRsi = r == null ? 50 : r;
  // 3) Posición dentro del rango de 5 años (máximo y mínimo de las velas)
  const hi = Math.max(...b.map(x => x[2]), P), lo = Math.min(...b.map(x => x[3]), P);
  const rg = hi > lo ? (P - lo) / (hi - lo) : 0.5;
  const sRg = rg * 100;
  // 4) Caída desde el máximo, comparada con las caídas que ese mismo activo ha tenido
  let mx = 0; const dds = [];
  for (let i = 0; i < n; i++) { if (c[i] > mx) mx = c[i]; dds.push(c[i] / mx - 1); }
  const dd = P / Math.max(hi, mx) - 1;
  const sDdFin = pct(dds, dd); // % del tiempo que el activo estuvo igual o más caído que hoy
  const idx = Math.round(Math.max(0, Math.min(100, (sEst + sRsi + sRg + sDdFin) / 4)));
  out.push({
    s: sym, n: nom, g: grp, i: idx, p: P,
    e: +sma.toFixed(4), r: r == null ? null : Math.round(r), g5: +rg.toFixed(3), dd: +dd.toFixed(3),
    c: [Math.round(sEst), Math.round(sRsi), Math.round(sRg), Math.round(sDdFin)],
    nb: n, ds: d ? 1 : 0
  });
}
out.sort((a, b) => a.i - b.i);
fs.writeFileSync('caro_barato.json', JSON.stringify({ t: Math.floor(Date.now() / 1000), activos: out.length, f: out }));
console.log('activos', out.length);
