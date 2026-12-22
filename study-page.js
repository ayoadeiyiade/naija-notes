// Shows progress, and draws each finished result as a bitmap (gzip bytes, one bit per 3x3 block) so it can be saved from a screenshot.
const $ = i => document.getElementById(i), W = 400, H = 240, CAP = W * H / 8 - 12; const out = {};
function draw(b, p) {
  const part = b.subarray(p * CAP, (p + 1) * CAP), all = new Uint8Array(W * H / 8), v = new DataView(all.buffer);
  v.setUint32(0, 0x4e4e5331); v.setUint32(4, b.length); v.setUint16(8, p); v.setUint16(10, part.length); all.set(part, 12);
  const x = $('c').getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 720); x.fillStyle = '#000';
  for (let i = 0; i < W * H; i++) if (all[i >> 3] >> (7 - (i & 7)) & 1) x.fillRect((i % W) * 3, Math.floor(i / W) * 3, 3, 3);
}
async function show(n, o) {
  const z = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); out[n] = z;
  for (let p = 0; p * CAP < z.length; p++) { const b = document.createElement('button'); b.textContent = `${n} ${p + 1}`; b.onclick = () => draw(z, p); $('pages').append(b); }
}
$('run').onclick = () => { $('run').disabled = true; const w = new Worker('study.js' + location.search, { type: 'module' }); w.onmessage = ({ data: d }) => { if (d.s) $('s').textContent = d.s; if (d.name) show(d.name, d.data); }; w.onerror = e => { $('s').textContent = 'Stopped: ' + e.message; }; w.postMessage(0); };
