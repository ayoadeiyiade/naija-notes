import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { wilson, off, on, table } from '../report.js';
const raw = f => fs.readFileSync(new URL('../results/' + f, import.meta.url), 'utf8');
test('Wilson interval matches a known value', () => { const [a, b] = wilson(39, 60); assert.ok(Math.abs(a - 0.526) < 0.01 && Math.abs(b - 0.759) < 0.01); });
test('raw scores reproduce the README figure for translation off', () => {
  const q = Object.values(off(raw('2026-12-22-scores.txt'))).flatMap(x => x.filter(y => y.half === 0));
  assert.equal(q.length, 60); assert.equal(Math.round(100 * q.filter(y => y.first).length / 60), 65);
});
test('translation-on percentages give whole counts', () => {
  const t = on(raw('2026-12-22-translated.txt')); for (const l of ['hau', 'ibo', 'yor']) assert.ok(Number.isInteger(t[l].first * 20 / 100)); assert.equal(t.all.first, 85);
});
test('report prints a table with intervals', () => { const s = table(); assert.match(s, /All three \(60\)/); assert.match(s, /\(\d+ to \d+\)/); });
