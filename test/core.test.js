import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { cleanPage, sentences, passages, BM25, fuse, fromPidgin, keywords, summary, tokens } from '../core.js';
const pages = fs.readFileSync(new URL('../sample-notes.txt', import.meta.url), 'utf8').split('\f');
test('marks and hooked letters are folded', () => { assert.deepEqual(tokens('Ọ̀rọ̀ ƙasa'), ['oro', 'kasa']); });
test('hyphenated line ends are rejoined', () => { assert.equal(cleanPage('evapo-\nration is\nslow'), 'evaporation is slow'); });
test('abbreviations and initials do not end a sentence', () => { assert.equal(sentences('See Dr. A. Bello, e.g. page two. It rained.').length, 2); });
test('passages keep every sentence, one page each', () => {
  const ps = passages(pages, 'n'); assert.equal(new Set(ps.map(p => p.page)).size, 3);
  pages.forEach((t, i) => sentences(cleanPage(t)).forEach(s => assert.ok(ps.some(p => p.page === i + 1 && p.text.includes(s)), s)));
  assert.ok(ps.every(p => p.text.split(/\s+/).length <= 110));
});
test('a wall of text without full stops is still split', () => { const ps = passages([Array(500).fill('word').join(' ')], 'n'); assert.equal(ps.length, 5); });
test('empty pages give no passages', () => { assert.deepEqual(passages(['', '  \n '], 'n'), []); });
test('BM25 finds the right page', () => { const ps = passages(pages, 'n'), s = new BM25(ps.map(p => p.text)).scores('What are aquifers?'); assert.equal(ps[s.indexOf(Math.max(...s))].page, 2); });
test('fusion ignores keyword ranks when nothing matched', () => { assert.deepEqual(fuse([{ scores: [0.1, 0.9, 0.5] }, { scores: new Float64Array(3), words: true }]), [1, 2, 0]); });
test('keywords are content words', () => { const k = keywords([...new Set(passages(pages, 'n').flatMap(p => p.sents))]); assert.ok(k.length >= 5); assert.ok(!k.some(x => /^(the|and|this)$/i.test(x))); console.log(k); });
test('summary quotes real sentences in order', () => { const ps = passages(pages, 'n'), v = ps.map((_, i) => Float32Array.from([Math.cos(i), Math.sin(i)])), s = summary(ps, v); assert.ok(s.length); s.forEach(x => assert.ok(pages[x.page - 1].replace(/\s+/g, ' ').includes(x.text))); });
test('Pidgin questions turn into rough English', () => {
  assert.equal(fromPidgin('Wetin dey make rain fall?'), 'What causes rain fall?');
  assert.equal(fromPidgin('How cloud dey take form?'), 'How does cloud form?');
  assert.equal(fromPidgin('Why flood dey happen for city after heavy rain?'), 'Why flood happen for city after heavy rain?');
});
