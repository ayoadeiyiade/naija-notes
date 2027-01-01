// Recomputes the headline tables from the raw files in results/ and adds 95% Wilson intervals.
// Usage: node report.js
import fs from 'node:fs';
const dir = new URL('./results/', import.meta.url), Z = 1.96;
export const wilson = (k, n) => { const p = k / n, d = 1 + Z * Z / n, c = (p + Z * Z / (2 * n)) / d, h = Z * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; };
export const fmt = (k, n) => { const [a, b] = wilson(k, n); return `${Math.round(100 * k / n)}% (${Math.round(100 * a)} to ${Math.round(100 * b)})`; };
// Translation off: one line per language, questions separated by ';', fields half,first,top8,score_right,score_removed.
export function off(text) {
  const out = {};
  for (const line of text.split('\n').slice(1).filter(x => /^(hau|ibo|yor) /.test(x))) {
    const [l, rest] = line.split(' '); out[l] = rest.split(';').map(q => { const [half, first, top8, have, none] = q.split(',').map(Number); return { half, first, top8, have, none }; });
  }
  return out;
}
// Translation on: only percentages were saved, so counts are recovered as percent x n / 100 (n is 20 per language).
export function on(text) {
  const out = {}, part = text.split('Second half (60)')[1].split('Taking the higher')[0];
  for (const m of part.matchAll(/^(hau|ibo|yor|all)\s+top8\s+(\d+)%\s+first\s+(\d+)%/gm)) out[m[1]] = { n: m[1] === 'all' ? 60 : 20, top8: +m[2], first: +m[3] };
  return out;
}
const k = (a, f) => a.filter(f).length;
export function table() {
  const o = off(fs.readFileSync(new URL('2026-12-22-scores.txt', dir), 'utf8')), t = on(fs.readFileSync(new URL('2026-12-22-translated.txt', dir), 'utf8'));
  const rows = ['| Right passage ranked first, held-out half | Translation off | Translation on |', '|---|---|---|'];
  const all = Object.values(o).flatMap(q => q.filter(x => x.half === 0));
  for (const l of ['hau', 'ibo', 'yor']) { const q = o[l].filter(x => x.half === 0); rows.push(`| ${{ hau: 'Hausa', ibo: 'Igbo', yor: 'Yorùbá' }[l]} (${q.length}) | ${fmt(k(q, x => x.first), q.length)} | ${fmt(Math.round(t[l].first * t[l].n / 100), t[l].n)} |`); }
  rows.push(`| All three (${all.length}) | ${fmt(k(all, x => x.first), all.length)} | ${fmt(Math.round(t.all.first * 60 / 100), 60)} |`);
  return rows.join('\n');
}
if (process.argv[1] === new URL(import.meta.url).pathname) console.log(table());
