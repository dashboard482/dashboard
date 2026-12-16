// Escáner de formaciones: usa el MISMO motor que formaciones.html (se extrae del propio HTML)
// y recorre las velas guardadas en historico/. Salida: formaciones.json
const fs = require('fs');
const html = fs.readFileSync('formaciones.html', 'utf8');
const motor = html.slice(html.indexOf('/*FORM*/'), html.indexOf('/*FIN*/'));
const lista = JSON.parse(html.match(/var LISTA=(\[\[[\s\S]*?\]\]);/)[1]);
function atr(b){var n=Math.min(14,b.length-1),t=0,i;for(i=b.length-n;i<b.length;i++){var pc2=b[i-1][4];t+=Math.max(b[i][2]-b[i][3],Math.abs(b[i][2]-pc2),Math.abs(b[i][3]-pc2))}return t/n}
const detecta = new Function('atr', motor + ';return {detecta:detecta,FDIR:FDIR};')(atr);
const nombre = s => s.replace(/[^A-Za-z0-9]+/g, '_');
const out = [];
let activos = 0;
for (const [sym, nom, grp] of lista) {
  let ok = false;
  for (const [tf, pref] of [['w', 'w'], ['d', 'd'], ['h', 'h']]) {
    const f = `historico/${pref}_${nombre(sym)}.json`;
    if (!fs.existsSync(f)) continue;
    let j;
    try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    if (!j || !j.b || j.b.length < 40) continue;
    ok = true;
    const b = j.b.map(x => x.slice());
    const P = j.p > 0 ? j.p : b[b.length - 1][4];
    b[b.length - 1][4] = P;
    let pats = [];
    try { pats = detecta.detecta(b, tf); } catch (e) { console.log('error', sym, tf, e.message); }
    const n = b.length;
    let uno = false;
    for (const x of pats) {
      if (uno) break;
      if (x.q < 65 || x.estado === 'invalid' || x.a === 2) continue;
      const fin = x.objF != null ? x.objF : x.obj;
      if (fin != null && Math.abs(fin / P - 1) < 0.03) continue;
      uno = true;
      const dir = x.estado === 'broken' && x.brkDir ? (x.brkDir === 'alza' ? 'alcista' : 'bajista') : detecta.FDIR[x.k];
      out.push({
        s: sym, n: nom, g: grp, tf, k: x.k, e: x.estado, q: x.q, d: dir,
        a: x.a||0,
        hace: x.estado === 'broken' ? n - 1 - x.brk : null,
        p: P,
        o: x.obj != null ? +x.obj.toPrecision(6) : null,
        of: x.objF != null ? +x.objF.toPrecision(6) : null,
        nv: x.nivel != null ? +x.nivel.toPrecision(6) : null,
        st: x.stop != null ? +x.stop.toPrecision(6) : null
      });
    }
  }
  if (ok) activos++;
}
out.sort((a, b) => b.q - a.q);
fs.writeFileSync('formaciones.json', JSON.stringify({ t: Math.floor(Date.now() / 1000), activos, f: out }));
console.log('activos', activos, 'formaciones', out.length);
