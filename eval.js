// Sets the refusal threshold on half of the sampled questions and reports the other half.
// Questions come from AfriQA's train and dev files only; its test questions are kept for the paper.
import { load, embed, check, Notes } from './models.js';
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
    const N = new Notes(t.map(x => ({ text: x })), vecs), out = [];
    for (let i = 0; i < Q.length; i++) for (const k of ['q', 'e']) {
      const x = Q[i], top = (await N.rank(x[k])).slice(0, 9), s = await check(x[k], top.map(j => t[j])), all = top.map((j, r) => ({ i: j, score: s[r] }));
      // with the right passage in the file, and with it taken out
      const best = h => h.slice(0, 8).sort((p, r) => r.score - p.score), a = best(all), b = best(all.filter(h => h.i !== x.g));
      out.push({ l: x.l, k, dev: x.dev, right: a[0].i === x.g, in8: a.some(h => h.i === x.g), have: a[0].score, none: b[0].score }); S(`Question ${i + 1} of ${Q.length}`);
    }
    const mean = (a, f) => a.length ? 100 * a.reduce((s, x) => s + f(x), 0) / a.length : NaN;
    // threshold: best average of (right passage shown) and (absent answer refused) on the setting half, both question versions
    const D = out.filter(x => x.dev); let th = 0, bs = -1;
    for (let c = 0.005; c < 1; c += 0.005) { const v = mean(D, x => +(x.right && x.have >= c)) + mean(D, x => +(x.none < c)); if (v > bs) { bs = v; th = c; } }
    const line = (n, a) => `${n.padEnd(18)} n=${String(a.length).padStart(3)}  in top 8 ${mean(a, x => +x.in8).toFixed(0)}%  ranked first ${mean(a, x => +x.right).toFixed(0)}%  shown and right ${mean(a, x => +(x.right && x.have >= th)).toFixed(0)}%  shown but wrong ${mean(a, x => +(!x.right && x.have >= th)).toFixed(0)}%  refused when absent ${mean(a, x => +(x.none < th)).toFixed(0)}%`;
    const H = out.filter(x => !x.dev), txt = [`passages ${t.length}, questions ${Q.length}, threshold ${th.toFixed(3)} (set on ${D.length / 2} questions, results below on the other ${H.length / 2})`];
    for (const k of ['q', 'e']) { txt.push(k === 'q' ? '\nAsked in the language' : '\nSame questions in English'); for (const l of ['hau', 'ibo', 'yor']) txt.push(line(l, H.filter(x => x.k === k && x.l === l))); txt.push(line('all', H.filter(x => x.k === k))); }
    txt.push(`\nembedding ${(1000 * t.length / (t1 - t0)).toFixed(1)} passages/s, ${((performance.now() - t1) / (Q.length * 2)).toFixed(0)} ms per search with check, cores ${self.crossOriginIsolated ? 'several' : 'one'} of ${navigator.hardwareConcurrency}`);
    txt.push('\nRaw: language, version, setting half, gold ranked first, gold in top 8, score with gold present, score with gold removed', out.map(x => [x.l, x.k, +x.dev, +x.right, +x.in8, x.have.toFixed(3), x.none.toFixed(3)].join(',')).join(';'));
    postMessage({ out: txt.join('\n') }); S('Finished');
  } catch (err) { S('Stopped: ' + err.message); console.error(err); }
};
