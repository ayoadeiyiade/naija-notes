// Measures the app with translation on, at both cut-offs, on each half of the sampled questions.
// Questions come from AfriQA's train and dev files only; its test questions are kept for the paper.
import { load, embed, check, Notes, toEnglish, SURE, MAYBE } from './models.js';
const S = s => postMessage({ s }), R = 'https://raw.githubusercontent.com/masakhane-io/afriqa/main/data/gold_passages/';
const PER = +(new URLSearchParams(self.location.search).get('n') || 60);
const parse = t => { t = t.replace(/: NaN\b/g, ': null'); // AfriQA writes missing values as NaN
  try { const d = JSON.parse(t); return Array.isArray(d) ? d : [d]; } catch { return t.split('\n').filter(x => x.trim()).map(x => JSON.parse(x)); } };
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
onmessage = async () => {
  try {
    S('Loading models'); await load((a, b) => S(`Downloading ${Math.round(a / 1e6)} MB`));
    const pool = new Map(), Q = [];
    for (const [l, sp] of [['hau', ['train', 'dev']], ['ibo', ['train', 'dev']], ['yor', ['train']]]) {
      const rows = []; for (const s of sp) rows.push(...parse(await (await fetch(`${R}${l}/gold_span_passages.afriqa.${l}.en.${s}.json`)).text()));
      shuffle(rows.filter(r => r.context?.trim() && r.question_lang?.trim() && r.question_translated?.trim())).forEach((r, i) => { const c = r.context.trim(); if (i < PER * 3 && !pool.has(c)) pool.set(c, pool.size); if (i < PER) Q.push({ l, q: r.question_lang, e: r.question_translated, g: pool.get(c), dev: i % 2 === 0 }); });
    }
    const t = [...pool.keys()], t0 = performance.now(), vecs = await embed(t, 'passage', (a, b) => S(`Reading passage ${a} of ${b}`)), t1 = performance.now();
    const N = new Notes(t.map(x => ({ text: x })), vecs), code = { hau: 'ha', ibo: 'ig', yor: 'yo' }, rows = [], said = [];
    for (const [i, x] of Q.entries()) {
      const en = await toEnglish(x.q, code[x.l], (a, b) => S(`Getting translator, ${Math.round(100 * a / b)}%`)); said.push(`${x.l} | ${x.e} | ${en}`);
      const top = (await N.rank([x.q, en])).slice(0, 9), st = await check(en, top.map(j => t[j])), so = await check(x.q, top.map(j => t[j]));
      const row = { l: x.l, dev: x.dev };
      for (const [n, f] of [['translation', r => st[r]], ['higher of the two', r => Math.max(st[r], so[r])]]) {
        const all = top.map((j, r) => ({ i: j, score: f(r) })), best = h => h.slice(0, 8).sort((p, r) => r.score - p.score), a = best(all), b = best(all.filter(h => h.i !== x.g));
        row[n] = { in8: a.some(h => h.i === x.g), right: a[0].i === x.g, have: a[0].score, none: b[0].score };
      }
      rows.push(row); S(`Question ${i + 1} of ${Q.length}`);
    }
    const pct = (a, f) => (100 * a.filter(f).length / a.length).toFixed(0).padStart(3) + '%', txt = [`passages ${t.length}, questions ${Q.length}, translated to English first`];
    for (const half of [true, false]) for (const n of ['translation', 'higher of the two']) {
      txt.push(`\n${half ? 'First half' : 'Second half (compare with results/2026-12-22)'}, scored with ${n}`);
      for (const l of ['hau', 'ibo', 'yor', 'all']) {
        const a = rows.filter(r => r.dev === half && (l === 'all' || r.l === l)).map(r => r[n]);
        txt.push(`${l}  top8 ${pct(a, x => x.in8)}  first ${pct(a, x => x.right)}  ` + [SURE, MAYBE].map(c => `[${c}] right ${pct(a, x => x.right && x.have >= c)} wrong ${pct(a, x => !x.right && x.have >= c)} refused-when-absent ${pct(a, x => x.none < c)}`).join('  '));
      }
    }
    txt.push('\nTranslations: language | AfriQA human translation | ours', ...said); postMessage({ out: txt.join('\n') }); S('Finished');
  } catch (err) { S('Stopped: ' + err.message); console.error(err); }
};
