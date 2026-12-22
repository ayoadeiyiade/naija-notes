// The two open models. Both run on the visitor's device; text is never sent anywhere.
import { env, pipeline, AutoTokenizer, AutoModelForSequenceClassification } from './vendor/transformers.min.js';
import { BM25, dot, fuse } from './core.js';
env.allowLocalModels = false;
export const EMBED = 'Xenova/multilingual-e5-small', CHECK = 'sno-lab/multilingual-reranker-small-int8';
// Two cut-offs, picked by hand from the measurement in results/. Between them the app shows the line but says it is unsure.
export const SURE = 0.5, MAYBE = 0.1;
let embedder, tok, checker;

export async function load(onprogress = () => {}) {
  const seen = {};
  const progress_callback = p => { if (p.status === 'progress' && p.total) { seen[p.name + p.file] = [p.loaded, p.total]; const v = Object.values(seen); onprogress(v.reduce((a, x) => a + x[0], 0), v.reduce((a, x) => a + x[1], 0)); } };
  embedder ??= await pipeline('feature-extraction', EMBED, { dtype: 'q8', device: 'wasm', progress_callback });
  tok ??= await AutoTokenizer.from_pretrained(CHECK, { progress_callback });
  checker ??= await AutoModelForSequenceClassification.from_pretrained(CHECK, { dtype: 'q8', device: 'wasm', progress_callback });
}
export async function embed(texts, kind, onstep = () => {}) {
  const out = [], B = 8;
  for (let i = 0; i < texts.length; i += B) {
    const t = await embedder(texts.slice(i, i + B).map(x => `${kind}: ${x}`), { pooling: 'mean', normalize: true });
    const [n, d] = t.dims; for (let j = 0; j < n; j++) out.push(Float32Array.from(t.data.subarray(j * d, (j + 1) * d)));
    onstep(Math.min(texts.length, i + B), texts.length);
  }
  return out;
}
export async function check(q, texts) {
  const { logits } = await checker(tok(new Array(texts.length).fill(q), { text_pair: texts, padding: true, truncation: true, max_length: 512 }));
  return Array.from(logits.data, x => 1 / (1 + Math.exp(-Number(x))));
}
export class Notes {
  constructor(ps, vecs) { this.ps = ps; this.vecs = vecs; this.bm = new BM25(ps.map(p => p.text)); }
  async rank(q) {
    const [v] = await embed([q], 'query');
    return fuse(this.vecs.map(x => dot(v, x)), this.bm.scores(q));
  }
  async search(q, k = 8) {
    const top = (await this.rank(q)).slice(0, k), s = await check(q, top.map(i => this.ps[i].text));
    return top.map((i, j) => ({ i, score: s[j] })).sort((a, b) => b.score - a.score);
  }
  async answer(q) {
    const hits = await this.search(q), best = hits[0], level = !best || best.score < MAYBE ? 'no' : best.score < SURE ? 'maybe' : 'yes';
    let mark = null;
    if (level !== 'no') { const s = this.ps[best.i].sents, sc = await check(q, s); mark = sc.indexOf(Math.max(...sc)); }
    return { level, mark, hits: hits.slice(0, 3).map(h => ({ ...this.ps[h.i], score: h.score })) };
  }
}
