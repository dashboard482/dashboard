// Fiabilidad histórica de las formaciones: usa el MISMO motor que formaciones.html y las velas de historico/.
// Para cada ruptura detectada en el pasado mide, desde el cierre de la ruptura, qué ocurrió después:
// primer objetivo (mitad), objetivo completo o stop (invalidación), lo que llegue antes. Salida: fiabilidad.json
const fs = require('fs');
const html = fs.readFileSync('formaciones.html', 'utf8');
const motor = html.slice(html.indexOf('/*FORM*/'), html.indexOf('/*FIN*/'));
const lista = JSON.parse(html.match(/var LISTA=(\[\[[\s\S]*?\]\]);/)[1]);
function atr(b){var n=Math.min(14,b.length-1),t=0,i;for(i=b.length-n;i<b.length;i++){var pc2=b[i-1][4];t+=Math.max(b[i][2]-b[i][3],Math.abs(b[i][2]-pc2),Math.abs(b[i][3]-pc2))}return t/n}
const D = new Function('atr', motor + ';return {detecta:detecta};')(atr);
const nombre = s => s.replace(/[^A-Za-z0-9]+/g, '_');
const CFG = { w: { step: 2, H: 26 }, d: { step: 3, H: 40 } };
const g = {}, a = {};
const add = (m, key, r) => { const v = m[key] || (m[key] = [0, 0, 0, 0, 0]); v[0]++; if (r === 'h1') v[1]++; else if (r === 'hf') { v[1]++; v[2]++; } else if (r === 's') v[3]++; else v[4]++; };
let casos = 0, activos = 0;
for (const [sym] of lista) {
  let ok = false;
  for (const tf of ['w', 'd']) {
    const f = `historico/${tf}_${nombre(sym)}.json`;
    if (!fs.existsSync(f)) continue;
    let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    if (!j || !j.b || j.b.length < 100) continue;
    ok = true;
    const b = j.b, N = b.length, { step, H } = CFG[tf];
    for (let t = 60; t < N; t += step) {
      let pats;
      try { pats = D.detecta(b.slice(0, t + 1), tf); } catch (e) { continue; }
      for (const x of pats) {
        if (x.estado !== 'broken' || x.brk == null || x.brk <= t - step || x.a) continue;
        if (x.stop == null || x.objF == null) continue;
        const up = x.brkDir === 'alza', en = b[x.brk][4], half = x.obj, full = x.objF, stop = x.stop;
        if (up ? !(stop < en && half > en && full > half) : !(stop > en && half < en && full < half)) continue;
        // simulación hacia delante desde la barra siguiente a la ruptura (si en la misma barra se tocan stop y objetivo, gana el stop)
        let res = null, gotHalf = false, last = Math.min(N - 1, x.brk + H);
        for (let k = x.brk + 1; k <= last; k++) {
          const hi = b[k][2], lo = b[k][3];
          const hitStop = up ? lo <= stop : hi >= stop;
          if (hitStop) { res = gotHalf ? 'h1' : 's'; break; }
          const hitHalf = up ? hi >= half : lo <= half, hitFull = up ? hi >= full : lo <= full;
          if (hitFull) { res = 'hf'; break; }
          if (hitHalf) gotHalf = true;
        }
        if (!res) { if (gotHalf) res = 'h1'; else if (x.brk + H <= N - 1) res = 'nr'; else continue; }
        const key = x.k + '|' + tf;
        add(g, key, res); (a[sym] || (a[sym] = {})); add(a[sym], key, res); casos++;
      }
    }
  }
  if (ok) activos++;
}
// por activo solo se guardan los tipos con 4 o más casos
for (const s in a) { for (const k in a[s]) if (a[s][k][0] < 4) delete a[s][k]; if (!Object.keys(a[s]).length) delete a[s]; }
fs.writeFileSync('fiabilidad.json', JSON.stringify({ t: Math.floor(Date.now() / 1000), activos, casos, H: { w: CFG.w.H, d: CFG.d.H }, f: ['n', 'objetivo1', 'completo', 'stop', 'sin_resolver'], g, a }));
console.log('activos', activos, 'casos', casos);
