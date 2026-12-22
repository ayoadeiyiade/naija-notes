// The two open models. Both run on the visitor's device; text is never sent anywhere.
import { env, pipeline, AutoTokenizer, AutoModelForSequenceClassification } from './vendor/transformers.min.js';
import { BM25, dot, fuse } from './core.js';
env.allowLocalModels = false;
export const EMBED = 'Xenova/multilingual-e5-small', CHECK = 'sno-lab/multilingual-reranker-small-int8';
export const THRESHOLD = 0.5; // replaced by the value measured in eval.html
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
  async search(q, { k = 8, skip = -1 } = {}) {
    const [v] = await embed([q], 'query');
    const d = this.vecs.map(x => dot(v, x)), l = this.bm.scores(q);
    const top = fuse(d, l).filter(i => i !== skip).slice(0, k), s = await check(q, top.map(i => this.ps[i].text));
    return top.map((i, j) => ({ i, score: s[j] })).sort((a, b) => b.score - a.score);
  }
  async answer(q, threshold = THRESHOLD) {
    const hits = await this.search(q), best = hits[0], found = !!best && best.score >= threshold;
    let mark = null;
    if (found) { const s = this.ps[best.i].sents, sc = await check(q, s); mark = sc.indexOf(Math.max(...sc)); }
    return { found, mark, hits: hits.slice(0, 3).map(h => ({ ...this.ps[h.i], score: h.score })) };
  }
}
