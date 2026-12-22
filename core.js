// Text handling and scoring. No DOM, no models, so it can be tested in Node.
export const STOP = new Set(('a an and are as at be been being but by can could did do does for from had has have he her his how i if in into is it its may might more most no not of on one only or other our out over she should so some such than that the their them then there these they this those through to too under up very was we were what when where which while who whom why will with would you your also each between both during before after about above below again all any because until same own just use used using many much small large big high low heavy down come comes make makes known called'
).split(' '));

export const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[ɓɗƙƴƁƊƘƳ]/g, c => 'bdkybdky'['ɓɗƙƴƁƊƘƳ'.indexOf(c)]).toLowerCase();
export const tokens = s => plain(s).match(/[\p{L}\p{N}]+/gu) || [];

// PDF text arrives as lines. Rejoin words split by a hyphen at a line end, and single line breaks.
export function cleanPage(t) {
  return t.replace(/\r/g, '').replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\u0001').replace(/\n/g, ' ').replace(/\u0001/g, '\n').trim();
}

const ABBR = /(?:\b(?:e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|Prof|Fig|No|al|cf|St|Eq|Vol|pp|p)|\b\p{Lu})\.$/u;
export function sentences(text) {
  const out = [];
  for (const block of text.split('\n')) {
    let cur = '';
    for (const part of block.split(/(?<=[.!?]["”’)]?)\s+/)) {
      cur = cur ? cur + ' ' + part : part;
      if (!ABBR.test(cur)) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

// Passages never cross a page, so every quote has one page number. One sentence of overlap.
export function passages(pages, doc, max = 110) {
  const out = [];
  pages.forEach((t, i) => {
    let buf = [], n = 0, fresh = 0;
    const flush = () => { if (fresh) out.push({ doc, page: i + 1, sents: buf.slice(), text: buf.join(' ') }); };
    for (let s of sentences(cleanPage(t))) {
      const w = s.split(/\s+/);
      for (let k = 0; k < w.length; k += max) { // very long "sentences" (tables, lists) are cut
        const piece = w.slice(k, k + max).join(' '), len = Math.min(max, w.length - k);
        if (n + len > max && fresh) { flush(); const last = buf[buf.length - 1], l = last.split(/\s+/).length; buf = l < max / 3 ? [last] : []; n = buf.length ? l : 0; fresh = 0; }
        buf.push(piece); n += len; fresh++;
      }
    }
    flush();
  });
  return out;
}

export class BM25 {
  constructor(texts, k1 = 0.9, b = 0.4) {
    this.k1 = k1; this.b = b; this.N = texts.length; this.post = new Map(); this.len = [];
    texts.forEach((t, i) => {
      const tf = new Map(), tk = tokens(t); this.len.push(tk.length);
      for (const w of tk) tf.set(w, (tf.get(w) || 0) + 1);
      for (const [w, f] of tf) { if (!this.post.has(w)) this.post.set(w, []); this.post.get(w).push([i, f]); }
    });
    this.avg = this.len.reduce((a, c) => a + c, 0) / Math.max(1, this.N);
  }
  scores(q) {
    const s = new Float64Array(this.N);
    for (const w of new Set(tokens(q))) {
      const p = this.post.get(w); if (!p) continue;
      const idf = Math.log(1 + (this.N - p.length + 0.5) / (p.length + 0.5));
      for (const [i, f] of p) s[i] += idf * f * (this.k1 + 1) / (f + this.k1 * (1 - this.b + this.b * this.len[i] / this.avg));
    }
    return s;
  }
}

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const order = s => Array.from(s.keys()).sort((a, b) => s[b] - s[a]);

// Reciprocal rank fusion. Passages with no word match get nothing from the keyword list.
export function fuse(dense, lex, k = 60) {
  const f = new Float64Array(dense.length);
  order(dense).forEach((i, r) => { f[i] += 1 / (k + r + 1); });
  order(lex).forEach((i, r) => { if (lex[i] > 0) f[i] += 1 / (k + r + 1); });
  return order(f);
}

export function keywords(texts, n = 10) {
  const score = new Map(), show = new Map();
  const total = texts.length;
  const seenIn = new Map();
  texts.forEach((t, d) => {
    for (const run of t.split(/[^\p{L}\p{M}\p{N}'’\s-]+/u)) {
      const w = run.split(/\s+/).filter(Boolean);
      for (let i = 0; i < w.length; i++) for (let g = 1; g <= 3 && i + g <= w.length; g++) {
        const ws = w.slice(i, i + g), low = ws.map(x => x.toLowerCase());
        if (STOP.has(low[0]) || STOP.has(low[g - 1]) || low.some(x => x === 'and' || x === 'or') || low.some(x => x.length < 3 || /^\d+$/.test(x))) continue;
        const key = low.join(' ');
        score.set(key, (score.get(key) || 0) + 1); if (!show.has(key) || /^\p{Ll}/u.test(ws[0])) show.set(key, ws.join(' '));
        if (!seenIn.has(key)) seenIn.set(key, new Set()); seenIn.get(key).add(d);
      }
    }
  });
  const rank = [...score].filter(([k, c]) => c > 1 || total < 3)
    .map(([k, c]) => [k, c * (1 + 0.8 * (k.split(' ').length - 1)) * (1 + Math.log(seenIn.get(k).size))]).sort((a, b) => b[1] - a[1]);
  const out = [];
  for (const [k] of rank) {
    if (out.some(o => ` ${o} `.includes(` ${k} `) || ` ${k} `.includes(` ${o} `))) continue;
    out.push(k); if (out.length === n) break;
  }
  return out.map(k => show.get(k));
}

// Extractive summary: passages closest to the document's centre, kept apart from each other, in reading order.
export function summary(ps, vecs, n = 4) {
  if (!ps.length) return [];
  const dim = vecs[0].length, c = new Float32Array(dim);
  vecs.forEach(v => { for (let i = 0; i < dim; i++) c[i] += v[i] / vecs.length; });
  const pick = [], rel = vecs.map(v => dot(v, c));
  while (pick.length < Math.min(n, ps.length)) {
    let best = -1, bs = -Infinity;
    for (let i = 0; i < ps.length; i++) {
      if (pick.includes(i)) continue;
      const red = pick.length ? Math.max(...pick.map(j => dot(vecs[i], vecs[j]))) : 0, s = 0.6 * rel[i] - 0.4 * red;
      if (s > bs) { bs = s; best = i; }
    }
    pick.push(best);
  }
  const used = new Set();
  return pick.sort((a, b) => a - b).map(i => {
    const s = ps[i].sents.find(x => { const l = x.split(/\s+/).length; return l >= 7 && l <= 45 && /[.!?]["”’)]?$/.test(x) && !used.has(x); });
    if (s) used.add(s); return s && { text: s, page: ps[i].page, doc: ps[i].doc };
  }).filter(Boolean);
}
