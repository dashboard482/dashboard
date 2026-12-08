// Pone al día los históricos largos (historico/aapl.json, btc.json, spx.json...) con las velas diarias recientes
// (historico/d_<SIMBOLO>.json). Solo añade días nuevos o corrige el último; no toca el pasado.
const fs = require('fs');
const dir = 'historico/';
const dia = t => Math.floor(t / 86400);
const norm = s => s.replace(/[^A-Za-z0-9]+/g, '_');
let ok = 0, nuevos = 0, sin = [];
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json') || /^[wdh]_/.test(f)) continue;
  let j; try { j = JSON.parse(fs.readFileSync(dir + f, 'utf8')); } catch (e) { continue; }
  if (!j || !j.s || !Array.isArray(j.t) || !Array.isArray(j.c) || j.t.length !== j.c.length || j.t.length < 100) continue;
  const df = dir + 'd_' + norm(j.s) + '.json';
  if (!fs.existsSync(df)) { sin.push(f); continue; }
  let d; try { d = JSON.parse(fs.readFileSync(df, 'utf8')); } catch (e) { continue; }
  if (!d || !Array.isArray(d.b) || !d.b.length) continue;
  const antes = j.t.length;
  let ult = dia(j.t[j.t.length - 1]);
  for (const b of d.b) {
    const t = b[0], c = b[4], dd = dia(t);
    if (!(c > 0)) continue;
    if (dd === ult) j.c[j.c.length - 1] = c;
    else if (dd > ult) { j.t.push(t); j.c.push(c); ult = dd; }
  }
  if (j.t.length !== antes || true) { fs.writeFileSync(dir + f, JSON.stringify(j)); }
  nuevos += j.t.length - antes; ok++;
}
console.log('actualizados', ok, 'dias nuevos', nuevos, 'sin velas diarias', sin.join(','));
