// AfriQA test-set study. A: dense and hybrid search for every test question, asked in the language and in English.
// B: a fixed random sample of Hausa, Igbo and Yorùbá test questions with machine translation and the reranker, at the cut-offs set earlier on train/dev questions.
import { load, embed, check, toEnglish } from './models.js';
import { BM25, dot, fuse } from './core.js';
const R = 'https://raw.githubusercontent.com/masakhane-io/afriqa/main/data/gold_passages/', P = new URLSearchParams(self.location.search), CUT = +(P.get('cut') || 0), PER = +(P.get('n') || 50);
const S = s => postMessage({ s }), FILES = ['bem/gold_span_passages.afriqa.bem.en.dev.json', 'bem/gold_span_passages.afriqa.bem.en.test.json', 'bem/gold_span_passages.afriqa.bem.en.train.json', 'hau/gold_span_passages.afriqa.hau.en.dev.json', 'hau/gold_span_passages.afriqa.hau.en.test.json', 'hau/gold_span_passages.afriqa.hau.en.train.json', 'ibo/gold_span_passages.afriqa.ibo.en.dev.json', 'ibo/gold_span_passages.afriqa.ibo.en.test.json', 'ibo/gold_span_passages.afriqa.ibo.en.train.json', 'kin/gold_span_passages.afriqa.kin.en.dev.json', 'kin/gold_span_passages.afriqa.kin.en.test.json', 'kin/gold_span_passages.afriqa.kin.en.train.json', 'swa/gold_span_passages.afriqa.swa.en.test.json', 'twi/gold_span_passages.afriqa.twi.en.dev.json', 'twi/gold_span_passages.afriqa.twi.en.test.json', 'twi/gold_span_passages.afriqa.twi.en.train.json', 'yor/gold_span_passages.afriqa.yor.en.test.json', 'yor/gold_span_passages.afriqa.yor.en.train.json', 'zul/gold_span_passages.afriqa.zul.en.dev.json', 'zul/gold_span_passages.afriqa.zul.en.test.json', 'zul/gold_span_passages.afriqa.zul.en.train.json'];
const parse = t => { t = t.replace(/([:\[,]\s*)NaN(?=\s*[,\]}])/g, '$1null'); try { const d = JSON.parse(t); return Array.isArray(d) ? d : [d]; } catch { return t.split('\n').filter(x => x.trim()).map(x => JSON.parse(x)); } };
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const rank = (s, g) => { let r = 1; for (let i = 0; i < s.length; i++) if (s[i] > s[g]) r++; return r; };
const top2 = (s, g) => { let a = -9, b = -9; for (let i = 0; i < s.length; i++) { if (s[i] > a) a = s[i]; if (i !== g && s[i] > b) b = s[i]; } return [Math.round(a * 1e5), Math.round(b * 1e5)]; };
onmessage = async () => {
  try {
    S('Loading models'); await load();
    const pool = new Map(), T = [], other = new Set();
    for (const f of FILES) for (const r of parse(await (await fetch(R + f)).text())) {
      const c = (r.context || '').trim(); if (!c || !r.question_lang?.trim() || !r.question_translated?.trim()) continue;
      if (!pool.has(c)) pool.set(c, pool.size); const l = f.split('/')[0];
      if (f.includes('.test.')) T.push({ l, q: r.question_lang, e: r.question_translated, g: pool.get(c) }); else other.add(r.question_translated.toLowerCase().trim());
    }
    let docs = [...pool.keys()], Q = T; const total = docs.length;
    if (CUT) { Q = ['hau', 'ibo', 'yor'].flatMap(l => T.filter(x => x.l === l).slice(0, CUT)); const u = [...new Set(Q.map(x => x.g))]; docs = u.map(i => docs[i]); Q = Q.map(x => ({ ...x, g: u.indexOf(x.g) })); } // small trial run
    const t0 = performance.now();
    // similar lengths together, so little time goes on padding
    const ord = docs.map((_, i) => i).sort((a, b) => docs[a].length - docs[b].length), ve = await embed(ord.map(i => docs[i]), 'passage', (a, b) => a % 80 === 0 && S(`Passage ${a} of ${b}, ${Math.round((performance.now() - t0) / 1e3)} s`));
    const vecs = []; ord.forEach((i, k) => { vecs[i] = ve[k]; }); const bm = new BM25(docs), A = { pool: total, cores: navigator.hardwareConcurrency, n: [], e: [], g: [], l: [] };
    const dense = v => Float64Array.from(vecs, x => dot(v, x)), pos = (o, g) => o.indexOf(g) + 1;
    for (let i = 0; i < Q.length; i += 40) {
      const b = Q.slice(i, i + 40), vn = await embed(b.map(x => x.q), 'query'), v2 = await embed(b.map(x => x.e), 'query');
      b.forEach((x, j) => { A.g.push(x.g); A.l.push(x.l); for (const [k, v, q] of [['n', vn[j], x.q], ['e', v2[j], x.e]]) { const d = dense(v); A[k].push([rank(d, x.g), pos(fuse([{ scores: d }, { scores: bm.scores(q), words: true }]), x.g), ...top2(d, x.g)]); } });
      S(`Search ${i + b.length} of ${Q.length}, ${Math.round((performance.now() - t0) / 1e3)} s`);
    }
    postMessage({ name: 'A', data: A });
    const B = [], code = { hau: 'ha', ibo: 'ig', yor: 'yo' }, pick = Object.keys(code).map(l => { const ix = Q.map((x, i) => i).filter(i => Q[i].l === l && !other.has(Q[i].e.toLowerCase().trim())); for (let i = ix.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ix[i], ix[j]] = [ix[j], ix[i]]; } return ix.slice(0, PER); });
    const list = []; for (let k = 0; k < PER; k++) for (const p of pick) if (p[k] !== undefined) list.push(p[k]);
    for (const [k, i] of list.entries()) {
      const x = Q[i], tm = performance.now(), mt = await toEnglish(x.q, code[x.l]), t1 = performance.now(), row = { i, mt, ms: [Math.round(t1 - tm)] };
      const search = async qs => { const v = await embed(qs, 'query'), D = v.map(dense); return { o: fuse(qs.flatMap((q, n) => [{ scores: D[n] }, { scores: bm.scores(q), words: true }])), d: rank(D[0], x.g) }; };
      const mo = await search([mt]); row.m = [mo.d, pos(mo.o, x.g)];
      for (const [name, qs, ask] of [['n', [x.q], x.q], ['t', [x.q, mt], mt], ['e', [x.e], x.e]]) {
        const { o } = await search(qs), t9 = o.slice(0, 9), by = t9.map((_, j) => j).sort((a, b) => docs[t9[a]].length - docs[t9[b]].length), s = [], t2 = performance.now();
        for (let j = 0; j < 9; j += 3) { const g = by.slice(j, j + 3), r = await check(ask, g.map(z => docs[t9[z]])); g.forEach((z, y) => { s[z] = Math.round(r[y] * 1e5); }); }
        row[name] = { r: pos(o, x.g), s }; row.ms.push(Math.round(performance.now() - t2));
      }
      B.push(row); S(`Checked ${k + 1} of ${list.length}, ${Math.round((performance.now() - t0) / 1e3)} s`); if ((k + 1) % 50 === 0 && k + 1 < list.length) postMessage({ name: `B${k + 1}`, data: B });
    }
    postMessage({ name: 'B', data: B }); S('Finished');
  } catch (e) { S('Stopped: ' + e.message); console.error(e); }
};
