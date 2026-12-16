// Mapa de correlaciones: calcula con los cierres diarios de historico/*.json
// la correlación de los rendimientos de 3 sesiones entre activos a 30, 90 y 365 sesiones. Salida: correlaciones.json
const fs = require('fs');
// [archivo, nombre, grupo, tipo]  tipo 'y' = rentabilidad de bono (se usa el cambio en puntos, no en %)
const A = [
  ['spx', 'S&P 500', 'Bolsa EE. UU.'], ['ixic', 'Nasdaq', 'Bolsa EE. UU.'], ['dji', 'Dow Jones', 'Bolsa EE. UU.'], ['rut', 'Russell 2000', 'Bolsa EE. UU.'],
  ['stoxx', 'Euro Stoxx 50', 'Europa y Asia'], ['dax', 'DAX', 'Europa y Asia'], ['cac', 'CAC 40', 'Europa y Asia'], ['ftse', 'FTSE 100', 'Europa y Asia'], ['ibex', 'IBEX 35', 'Europa y Asia'],
  ['n225', 'Nikkei 225', 'Europa y Asia'], ['hsi', 'Hang Seng', 'Europa y Asia'],
  ['aapl', 'Apple', 'Acciones'], ['msft', 'Microsoft', 'Acciones'], ['nvda', 'Nvidia', 'Acciones'], ['googl', 'Alphabet', 'Acciones'], ['amzn', 'Amazon', 'Acciones'], ['meta', 'Meta', 'Acciones'], ['tsla', 'Tesla', 'Acciones'],
  ['oro', 'Oro', 'Materias primas'], ['plata', 'Plata', 'Materias primas'], ['cobre', 'Cobre', 'Materias primas'], ['wti', 'Petróleo WTI', 'Materias primas'], ['brent', 'Petróleo Brent', 'Materias primas'], ['gas', 'Gas natural', 'Materias primas'],
  ['dxy', 'Dólar (DXY)', 'Divisas y tipos'], ['eurusd', 'EUR/USD', 'Divisas y tipos'], ['tnx', 'Bono EE. UU. 10A', 'Divisas y tipos', 'y'], ['vix', 'VIX', 'Divisas y tipos'],
  ['btc', 'Bitcoin', 'Cripto'], ['eth', 'Ethereum', 'Cripto'], ['sol', 'Solana', 'Cripto'], ['xrp', 'XRP', 'Cripto'],
];
const DIA = t => Math.floor((t > 1e11 ? t / 1000 : t) / 86400);
const series = {};
for (const a of A) {
  try { const j = JSON.parse(fs.readFileSync(`historico/${a[0]}.json`, 'utf8')); const m = {}; j.t.forEach((t, i) => { const c = j.c[i]; if (c != null && c > 0) m[DIA(t)] = +c; }); series[a[0]] = m; }
  catch (e) { console.log('falta', a[0]); }
}
const ok = A.filter(a => series[a[0]]);
// días maestros: sesiones del S&P 500 (las cripto cotizan también en fin de semana; se toma su cierre del mismo día)
const dias = Object.keys(series.spx).map(Number).sort((x, y) => x - y).slice(-420);
// rendimientos de 3 sesiones (solapados): corrige el desfase de horarios de cierre
// (Asia, divisas y futuros cierran a otra hora que Wall Street y el rendimiento diario sale artificialmente bajo)
const H = 3, R = {};
for (const a of ok) {
  const m = series[a[0]];
  const px = dias.map(d => { for (let k = 0; k <= 3; k++) { const v = m[d - k]; if (v != null) return v; } return null; });
  R[a[0]] = px.map((p1, i) => { const p0 = i >= H ? px[i - H] : null; if (p0 == null || p1 == null) return null; return a[3] === 'y' ? p1 - p0 : Math.log(p1 / p0); });
}
function corr(x, y, from, to) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = from; i < to; i++) { const a = x[i], b = y[i]; if (a == null || b == null) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
  if (n < (to - from) * 0.7 || n < 15) return null;
  const v = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  return isFinite(v) ? Math.round(v * 100) / 100 : null;
}
const N = dias.length, M = {};
for (const w of [30, 90, 365]) {
  M[w] = ok.map(a => ok.map(b => a === b ? 1 : corr(R[a[0]], R[b[0]], N - w, N)));
}
fs.writeFileSync('correlaciones.json', JSON.stringify({
  t: Math.floor(Date.now() / 1000), dia: dias[N - 1],
  a: ok.map(a => ({ k: a[0], n: a[1], g: a[2], y: a[3] === 'y' ? 1 : 0 })), m: M
}));
console.log('activos', ok.length, 'último día', new Date(dias[N - 1] * 864e5).toISOString().slice(0, 10));
