// The two open models. Both run on the visitor's device; text is never sent anywhere.
import { env, pipeline, AutoTokenizer, AutoModelForSequenceClassification } from './vendor/transformers.min.js';
import { BM25, dot, fuse, fromPidgin } from './core.js';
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
// NLLB translates questions to English. It is a large download, so it runs only when the visitor asks for it.
export const TRANSLATOR = 'Xenova/nllb-200-distilled-600M', NLLB = { yo: 'yor_Latn', ha: 'hau_Latn', ig: 'ibo_Latn' };
let translator;
export async function toEnglish(q, lang, onprogress = () => {}) {
  if (lang === 'pcm') return fromPidgin(q);
  if (!NLLB[lang]) return q;
  const seen = {};
  translator ??= pipeline('translation', TRANSLATOR, { dtype: 'q8', device: 'wasm', progress_callback: p => { if (p.status === 'progress' && p.total) { seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen); onprogress(v.reduce((a, x) => a + x[0], 0), v.reduce((a, x) => a + x[1], 0)); } } });
  try { const [r] = await (await translator)(q.normalize('NFC'), { src_lang: NLLB[lang], tgt_lang: 'eng_Latn', max_new_tokens: 80 }); return r.translation_text.trim(); }
  catch (e) { translator = null; throw e; }
}
export class Notes {
  constructor(ps, vecs) { this.ps = ps; this.vecs = vecs; this.bm = new BM25(ps.map(p => p.text)); }
  // qs holds the question as typed and, outside English, its translation. Each is searched by meaning and by words.
  async rank(qs) {
    const vs = await embed(qs, 'query');
    return fuse(qs.flatMap((q, n) => [{ scores: Float64Array.from(this.vecs, x => dot(vs[n], x)) }, { scores: this.bm.scores(q), words: true }]));
  }
  async answer(q, lang, translate, onprogress) {
    const en = lang === 'pcm' || translate ? await toEnglish(q, lang, onprogress) : q;
    const qs = en && en !== q ? [q, en] : [q], ask = qs[qs.length - 1];
    const top = (await this.rank(qs)).slice(0, 8), s = await check(ask, top.map(i => this.ps[i].text));
    const hits = top.map((i, j) => ({ i, score: s[j] })).sort((a, b) => b.score - a.score);
    const best = hits[0], level = !best || best.score < MAYBE ? 'no' : best.score < SURE ? 'maybe' : 'yes';
    let mark = null;
    if (level !== 'no') { const t = this.ps[best.i].sents, sc = await check(ask, t); mark = sc.indexOf(Math.max(...sc)); }
    return { level, mark, read: ask === q ? null : ask, hits: hits.slice(0, 3).map(h => ({ ...this.ps[h.i], score: h.score })) };
  }
}
