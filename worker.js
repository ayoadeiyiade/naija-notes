import { load, embed, Notes } from './models.js';
import { keywords, summary } from './core.js';
let notes;
onmessage = async ({ data: m }) => {
  const send = (type, x = {}) => postMessage({ id: m.id, type, ...x });
  try {
    if (m.type === 'read') {
      await load((a, b) => send('download', { a, b }));
      const vecs = await embed(m.ps.map(p => p.text), 'passage', (a, b) => send('reading', { a, b }));
      notes = new Notes(m.ps, vecs);
      send('done', { keywords: keywords([...new Set(m.ps.flatMap(p => p.sents))]), summary: summary(m.ps, vecs) });
    } else send('done', await notes.answer(m.q, m.lang, m.translate, (a, b) => send('translator', { a, b })));
  } catch (e) { send('error', { message: String(e?.message || e) }); }
};
