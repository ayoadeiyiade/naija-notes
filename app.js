import { passages } from './core.js';
const $ = id => document.getElementById(id);
// Verdict lines need a check by a fluent speaker of each language (see README).
const LANG = {
  yo: { name: 'Yorùbá', yes: 'Ó wà nínú àwọn ìwé rẹ', no: 'Kò sí nínú àwọn ìwé rẹ', maybe: 'Ó ṣeé ṣe kó jẹ́ èyí', tries: ['Báwo ni ìkùukùu ṣe ń dá?', 'Báwo ni àgbẹ̀ ṣe lè dáàbò bo ilẹ̀ rẹ̀?'] },
  ha: { name: 'Hausa', yes: 'Yana cikin takardunku', no: 'Babu shi a cikin takardunku', maybe: 'Wataƙila wannan ne', tries: ['Yaya girgije ke samuwa?', 'Ta yaya manomi zai kare ƙasarsa?'] },
  ig: { name: 'Igbo', yes: 'Ọ dị n’akwụkwọ gị', no: 'Ọ dịghị n’akwụkwọ gị', maybe: 'O nwere ike ịbụ nke a', tries: ['Kedu ka igwe ojii si etolite?', 'Kedu ka onye ọrụ ugbo ga-esi chebe ala ya?'] },
  pcm: { name: 'Pidgin', yes: 'E dey inside your notes', no: 'E no dey inside your notes', maybe: 'E fit be this one', tries: ['Wetin dey make rain fall?', 'Why flood dey happen for city after heavy rain?'] },
  en: { name: 'English', yes: 'It is in your notes', no: 'It is not in your notes', maybe: 'It may be this line', tries: ['Why does clay hold water on the surface?', 'Who discovered penicillin?'] },
};
let docs = [], isSample = false, ready = false, busy = false, seq = 0;
const jobs = new Map();
let worker;
function run(msg, on = {}) {
  if (!worker) {
    worker = new Worker('worker.js', { type: 'module' });
    worker.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; if (d.type === 'done') { jobs.delete(d.id); j.ok(d); } else if (d.type === 'error') { jobs.delete(d.id); j.no(new Error(d.message)); } else j.on[d.type]?.(d); };
    worker.onerror = e => { for (const j of jobs.values()) j.no(new Error(e.message || 'The reader could not start in this browser.')); jobs.clear(); worker = null; };
  }
  return new Promise((ok, no) => { const id = ++seq; jobs.set(id, { ok, no, on }); worker.postMessage({ id, ...msg }); });
}
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids); return e; };
const lang = () => document.querySelector('input[name=lang]:checked').value;

for (const [k, v] of Object.entries(LANG)) $('langs').append(el('label', {}, el('input', { type: 'radio', name: 'lang', value: k, checked: k === 'yo', onchange: tries }), v.name));

function fail(t) { $('fileerr').textContent = t; $('fileerr').hidden = !t; }
async function pdfPages(file) {
  const pdf = await import('./vendor/pdf.min.mjs'); pdf.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
  const d = await pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise, out = [];
  for (let i = 1; i <= d.numPages; i++) {
    const { items } = await (await d.getPage(i)).getTextContent(); let t = '', y = null, h = 0;
    for (const it of items) { if (!('str' in it)) continue; const ny = it.transform[5]; if (y !== null && it.str.trim() && Math.abs(ny - y) > 1.7 * (h || 12)) t += '\n\n'; t += it.str + (it.hasEOL ? '\n' : ''); if (it.str.trim()) { y = ny; h = it.height || h; } }
    out.push(t);
  }
  return out;
}
async function open(files, sample) {
  if (busy) return; fail(''); const got = [];
  for (const f of files) {
    try {
      const pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      if (!pdf && !/\.txt$/i.test(f.name) && f.type !== 'text/plain') { fail(`${f.name} is not a PDF or TXT file.`); continue; }
      const pages = pdf ? await pdfPages(f) : (await f.text()).split('\f'), ps = passages(pages, f.name);
      if (!ps.length) { fail(`No text found in ${f.name}. If it is a scan, the pages are pictures and cannot be read.`); continue; }
      got.push({ name: f.name, pages: pages.length, ps });
    } catch (e) { fail(e?.name === 'PasswordException' ? `${f.name} is locked with a password. Save an unlocked copy and open that.` : `${f.name} could not be opened. The file may be damaged.`); }
  }
  if (!got.length) return;
  docs = got; isSample = !!sample; ready = false; tries();
  $('picked').textContent = got.map(d => `${d.name}, ${d.pages} page${d.pages > 1 ? 's' : ''}`).join('; '); $('picked').hidden = false;
  $('start').hidden = false; $('about-file').hidden = true; $('answer').replaceChildren(); lock();
}
function lock() { $('q').disabled = $('go').disabled = !ready || busy; $('wait').hidden = ready; $('wait').textContent = docs.length ? 'Press “Read my notes” first.' : 'Open your notes first.'; document.querySelectorAll('#trylist button').forEach(b => { b.disabled = !ready || busy; }); }
function tries() { $('opt').hidden = $('tryhint').hidden = !['yo', 'ha', 'ig'].includes(lang()); $('tries').hidden = !isSample; $('trylist').replaceChildren(...LANG[lang()].tries.map(t => el('li', {}, el('button', { type: 'button', className: 'link', lang: lang(), textContent: t, onclick: () => { $('q').value = t; ask(); } })))); lock(); }

$('file').onchange = e => { open([...e.target.files]); e.target.value = ''; };
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = e => { e.preventDefault(); $('drop').classList.remove('over'); open([...e.dataTransfer.files]); };
$('sample').onclick = async () => { try { open([new File([await (await fetch('sample-notes.txt')).text()], 'Sample notes.txt', { type: 'text/plain' })], true); } catch { fail('The sample could not be loaded. Check your connection.'); } };

$('read').onclick = async () => {
  if (busy) return; busy = true; $('start').hidden = true; $('progress').hidden = false; fail(''); lock();
  const bar = (t, v) => { $('barlabel').textContent = t; v == null ? $('bar').removeAttribute('value') : $('bar').value = v; };
  bar('Getting the language models ready', null);
  try {
    const r = await run({ type: 'read', ps: docs.flatMap(d => d.ps) }, {
      download: ({ a, b }) => bar(a < b ? `Downloading models, ${Math.round(a / 1e6)} MB so far` : 'Starting the models', a < b ? a / Math.max(b, 3e8) : null),
      reading: ({ a, b }) => bar(`Reading passage ${a} of ${b}`, a / b) });
    ready = true; $('kw').textContent = r.keywords.join(', ') || 'Too short to list.';
    $('sum').replaceChildren(...r.summary.map(s => el('li', {}, `${s.text} (${docs.length > 1 ? s.doc + ', ' : ''}page ${s.page})`))); $('about-file').hidden = false;
  } catch (e) { console.error(e); $('start').hidden = false; fail('The models could not start. Check your connection and free space, then press “Read my notes” again.'); }
  $('progress').hidden = true; busy = false; lock(); if (ready) $('q').focus({ preventScroll: true });
};
const passage = (h, mark) => el('p', { className: 'quote', lang: 'en' }, ...h.sents.flatMap((s, i) => [i === mark ? el('span', { className: 'pen', textContent: s }) : s, i < h.sents.length - 1 && !/[.!?:;,]["”’)]?$/.test(s) ? el('br') : ' ']));
const src = h => el('p', { className: 'src', textContent: `${h.doc}, page ${h.page}` });
async function ask() {
  const q = $('q').value.trim(); if (!ready || busy) return; if (!q) { $('q').focus(); return; }
  busy = true; lock(); $('go').textContent = 'Looking…'; const L = LANG[lang()], code = lang();
  try {
    const r = await run({ type: 'ask', q, lang: code, translate: $('translate').checked }, { translator: ({ a, b }) => { $('go').textContent = a < b ? `Getting the translator, ${Math.round(100 * a / Math.max(b, 9e8))}%` : 'Looking…'; } });
    const v = el('p', { className: 'verdict' + (r.level === 'no' ? ' no' : ''), lang: code, textContent: L[r.level] }), out = [v];
    const note = { yes: 'It is in your notes.', maybe: 'Not sure about this one. Read the line and judge for yourself.', no: 'It is not in your notes, or the app missed it. Rewording the question can help.' }[r.level];
    if (code !== 'en' || r.level !== 'yes') out.push(el('p', { className: 'src', textContent: note }));
    if (r.level !== 'no') out.push(passage(r.hits[0], r.mark), src(r.hits[0]));
    const rest = r.level !== 'no' ? r.hits.slice(1) : r.hits;
    if (rest.length) out.push(el('details', {}, el('summary', { textContent: r.level !== 'no' ? 'Other passages that came close' : 'See the closest passages' }), ...rest.flatMap(h => [passage(h), src(h)])));
    $('answer').replaceChildren(...out); $('answer').dataset.score = r.hits[0]?.score ?? '';
    if (r.read) v.after(el('p', { className: 'src', lang: 'en', textContent: `Read as: “${r.read}”${r.level === 'yes' ? '' : ' If that is not what you asked, try other words.'}` }));
  } catch (e) { console.error(e); $('answer').replaceChildren(el('p', { className: 'err', textContent: $('translate').checked && !$('opt').hidden ? 'The translator could not finish. This device may not have enough memory. Untick it and try again.' : 'The search stopped before it finished. Press “Find the answer” to try again.' })); }
  busy = false; $('go').textContent = 'Find the answer'; lock();
}
$('form').onsubmit = e => { e.preventDefault(); ask(); };
$('q').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } };
tries();
