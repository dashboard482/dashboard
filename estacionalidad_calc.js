// Estacionalidad: rentabilidad de cada mes del año para cada activo (cierres de fin de mes de historico/*.json).
// Salida: estacionalidad.json  ->  por activo y periodo (10 años / 20 años / todo): media, mediana, % de años en positivo y n por mes.
const fs = require('fs');
const C = JSON.parse(fs.readFileSync('correlaciones.json', 'utf8')); // misma lista de activos que el mapa de correlaciones
const out = { t: Math.floor(Date.now() / 1000), a: [], s: {} };
const hoy = new Date();
for (const a of C.a) {
  let j; try { j = JSON.parse(fs.readFileSync(`historico/${a.k}.json`, 'utf8')); } catch (e) { continue; }
  // último cierre de cada mes
  const fin = {};
  j.t.forEach((t, i) => { const c = j.c[i]; if (c == null || !(c > 0)) return; const d = new Date((t > 1e11 ? t : t * 1000)); const k = d.getUTCFullYear() * 12 + d.getUTCMonth(); fin[k] = +c; });
  const ks = Object.keys(fin).map(Number).sort((x, y) => x - y);
  const actual = hoy.getUTCFullYear() * 12 + hoy.getUTCMonth();
  const R = []; // [año, mes, rentabilidad]
  for (let i = 1; i < ks.length; i++) {
    const k = ks[i]; if (k >= actual || ks[i - 1] !== k - 1) continue; // solo meses cerrados y consecutivos
    const r = a.y ? fin[k] - fin[k - 1] : fin[k] / fin[k - 1] - 1;
    R.push([Math.floor(k / 12), k % 12, r]);
  }
  if (R.length < 36) continue;
  const anioFin = hoy.getUTCFullYear() - 1;
  const st = {};
  for (const [p, desde] of [['10', anioFin - 9], ['20', anioFin - 19], ['t', 0]]) {
    st[p] = [];
    for (let m = 0; m < 12; m++) {
      const v = R.filter(x => x[1] === m && x[0] >= desde).map(x => x[2]).sort((x, y) => x - y);
      if (!v.length) { st[p].push(null); continue; }
      const med = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
      const r4 = x => Math.round(x * 1e5) / 1e5;
      st[p].push([r4(v.reduce((s, x) => s + x, 0) / v.length), r4(med), Math.round(v.filter(x => x > 0).length / v.length * 100), v.length]);
    }
  }
  out.a.push({ k: a.k, n: a.n, g: a.g, y: a.y, d: R[0][0] });
  out.s[a.k] = st;
}
fs.writeFileSync('estacionalidad.json', JSON.stringify(out));
console.log('activos', out.a.length);
