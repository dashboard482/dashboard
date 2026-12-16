// Historial público de aciertos.
// Registra cada señal del Hub en el momento en que aparece (con el commit de GitHub que lo prueba)
// y la sigue con velas reales hasta que se resuelve. Salida: aciertos.json
//
//  · Formaciones: rupturas confirmadas (formaciones.json). Mismas reglas que fiabilidad.json:
//    entrada = precio al detectarla, 1.er objetivo, objetivo completo y stop; lo que llegue antes.
//    Si en la misma vela se tocan stop y objetivo, cuenta el stop. Sin resolver en el plazo = caducada.
//  · Señales de mercado: cada cambio a «Compra fuerte» o «Venta fuerte» (senales.json),
//    resultado a 5 y 21 sesiones.
//
// Uso: node historial_aciertos.js            (registra lo actual y evalúa)
//      node historial_aciertos.js --backfill (reconstruye desde el historial de git; solo una vez)
const fs = require('fs');
const { execSync } = require('child_process');
const html = fs.readFileSync('formaciones.html', 'utf8');
const motor = html.slice(html.indexOf('/*FORM*/'), html.indexOf('/*FIN*/'));
function atr(b){var n=Math.min(14,b.length-1),t=0,i;for(i=b.length-n;i<b.length;i++){var pc2=b[i-1][4];t+=Math.max(b[i][2]-b[i][3],Math.abs(b[i][2]-pc2),Math.abs(b[i][3]-pc2))}return t/n}
const D = new Function('atr', motor + ';return {detecta:detecta};')(atr);
const nombre = s => s.replace(/[^A-Za-z0-9]+/g, '_');
const OUT = 'aciertos.json';
// plazo máximo para resolverse (en velas de su temporalidad) y duración de la vela
const H = { w: 26, d: 40, h: 42 };
const SEG = { w: 7 * 86400, d: 86400, h: 4 * 3600 };
const FRESCA = 3; // solo se registran rupturas de hace 3 velas o menos

const velasCache = {};
function velas(pref, s) {
  const k = pref + s;
  if (k in velasCache) return velasCache[k];
  let j = null;
  try { j = JSON.parse(fs.readFileSync(`historico/${pref}_${nombre(s)}.json`, 'utf8')); } catch (e) {}
  return (velasCache[k] = j && j.b && j.b.length ? j.b : null);
}
const r6 = x => x == null ? null : +(+x).toPrecision(6);

function cargar() {
  try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); }
  catch (e) { return { t: 0, desde: null, f: [], s: [], lab: {} }; }
}

// reconstruye stop y objetivos de la figura con el mismo motor, usando solo velas hasta el momento del escaneo
function niveles(x, T) {
  const b0 = velas(x.tf, x.s);
  if (!b0) return null;
  const b = b0.filter(v => v[0] <= T).map(v => v.slice());
  if (b.length < 40) return null;
  b[b.length - 1][4] = x.p;
  let pats;
  try { pats = D.detecta(b, x.tf); } catch (e) { return null; }
  let best = null, dist = 1e99;
  for (const y of pats) {
    if (y.k !== x.k || y.estado !== 'broken' || y.a || y.stop == null || y.obj == null || y.objF == null) continue;
    const dd = x.o != null ? Math.abs(y.obj / x.o - 1) : 0;
    if (dd < dist) { dist = dd; best = y; }
  }
  if (!best || dist > 0.02) return null;
  return { o: best.obj, of: best.objF, st: best.stop };
}

function registraFormaciones(H_, snap, sha) {
  const T = snap.t;
  let n = 0;
  for (const x of snap.f || []) {
    if (x.e !== 'broken' || x.a || x.hace == null || x.hace > FRESCA || !(x.p > 0)) continue;
    const key = x.s + '|' + x.tf + '|' + x.k + '|' + x.d;
    const lim = T - H[x.tf] * SEG[x.tf];
    if (H_.f.some(r => r.key === key && (r.res == null || r.t > lim))) continue;
    // si el escáner ya publicó el stop en el archivo se usa tal cual; en archivos antiguos se reconstruye con el mismo motor
    const nv = (x.st != null && x.o != null && x.of != null) ? { o: x.o, of: x.of, st: x.st } : niveles(x, T);
    if (!nv) continue;
    const up = x.d === 'alcista', en = x.p;
    if (up ? !(nv.st < en && nv.o > en && nv.of > nv.o) : !(nv.st > en && nv.o < en && nv.of < nv.o)) continue;
    H_.f.push({ key, s: x.s, n: x.n, g: x.g, tf: x.tf, k: x.k, d: x.d, q: x.q, t: T, sha,
      en: r6(en), o: r6(nv.o), of: r6(nv.of), st: r6(nv.st), res: null, h1: 0, tc: null, u: r6(en) });
    n++;
  }
  return n;
}

function registraSenales(H_, snap, sha, primera) {
  let n = 0;
  for (const x of snap.d || []) {
    const prev = H_.lab[x.s];
    H_.lab[x.s] = x.lab;
    if (primera || prev == null || prev === x.lab) continue;
    if (x.lab !== 'Compra fuerte' && x.lab !== 'Venta fuerte') continue;
    if (!(x.p > 0)) continue;
    H_.s.push({ s: x.s, n: x.n, g: x.g, lab: x.lab, de: prev, sc: x.sc, t: snap.t, sha, en: r6(x.p), r5: null, r21: null, u: r6(x.p) });
    n++;
  }
  return n;
}

function evalua(H_) {
  for (const r of H_.f) {
    if (r.res) continue;
    const b = velas(r.tf, r.s);
    if (!b) continue;
    const up = r.d === 'alcista';
    // la última vela semanal viene con la hora de descarga, no con su inicio real: se usa el inicio de la anterior + 7 días
    const ini = k => (r.tf === 'w' && k === b.length - 1 && k > 0) ? b[k - 1][0] + SEG.w : b[k][0];
    let i = b.findIndex((v, k) => ini(k) > r.t);
    r.u = r6(b[b.length - 1][4]);
    if (i < 0) continue;
    let got = 0, res = null, tc = null;
    const last = Math.min(b.length - 1, i + H[r.tf] - 1);
    for (let k = i; k <= last; k++) {
      const hi = b[k][2], lo = b[k][3];
      if (up ? lo <= r.st : hi >= r.st) { res = got ? 'h1' : 's'; tc = b[k][0]; break; }
      if (up ? hi >= r.of : lo <= r.of) { res = 'hf'; tc = b[k][0]; break; }
      if (up ? hi >= r.o : lo <= r.o) got = 1;
    }
    r.h1 = got;
    if (!res && i + H[r.tf] - 1 <= b.length - 1) { res = got ? 'h1' : 'nr'; tc = b[last][0]; r.u = r6(b[last][4]); }
    if (res) { r.res = res; r.tc = tc; }
  }
  for (const r of H_.s) {
    if (r.r21 != null) continue;
    const b = velas('d', r.s);
    if (!b) continue;
    const i = b.findIndex(v => v[0] > r.t);
    r.u = r6(b[b.length - 1][4]);
    if (i < 0) continue;
    const ret = k => b[k] ? +(b[k][4] / r.en - 1).toFixed(5) : null;
    if (r.r5 == null && i + 4 <= b.length - 1) r.r5 = ret(i + 4);
    if (i + 20 <= b.length - 1) r.r21 = ret(i + 20);
  }
}

function guarda(H_) {
  H_.t = Math.floor(Date.now() / 1000);
  H_.f.sort((a, b) => b.t - a.t);
  H_.s.sort((a, b) => b.t - a.t);
  fs.writeFileSync(OUT, JSON.stringify(H_));
}

const sh = c => execSync(c, { encoding: 'utf8', maxBuffer: 1 << 28 });
if (process.argv.includes('--backfill')) {
  const H_ = { t: 0, desde: null, f: [], s: [], lab: {} };
  const ev = [];
  for (const file of ['formaciones.json', 'senales.json']) {
    for (const line of sh(`git log --reverse --format=%H -- ${file}`).trim().split('\n')) {
      if (!line) continue;
      let j; try { j = JSON.parse(sh(`git show ${line}:${file}`)); } catch (e) { continue; }
      ev.push({ file, sha: line, j, t: j.t });
    }
  }
  ev.sort((a, b) => a.t - b.t);
  let primeraS = true, nf = 0, ns = 0;
  for (const e of ev) {
    if (e.file === 'formaciones.json') { if (!H_.desde) H_.desde = e.t; nf += registraFormaciones(H_, e.j, e.sha); }
    else { ns += registraSenales(H_, e.j, e.sha, primeraS); primeraS = false; }
  }
  evalua(H_);
  guarda(H_);
  console.log('backfill: formaciones', nf, 'señales', ns, 'snapshots', ev.length);
} else {
  const H_ = cargar();
  const sha = process.env.GITHUB_SHA || sh('git rev-parse HEAD').trim();
  let nf = 0, ns = 0;
  try { const j = JSON.parse(fs.readFileSync('formaciones.json', 'utf8')); if (!H_.desde) H_.desde = j.t; nf = registraFormaciones(H_, j, sha); } catch (e) { console.log('formaciones', e.message); }
  try { const j = JSON.parse(fs.readFileSync('senales.json', 'utf8')); ns = registraSenales(H_, j, sha, Object.keys(H_.lab).length === 0); } catch (e) { console.log('senales', e.message); }
  evalua(H_);
  guarda(H_);
  console.log('nuevas: formaciones', nf, 'señales', ns, '· total', H_.f.length, H_.s.length);
}
