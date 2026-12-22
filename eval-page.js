const $ = id => document.getElementById(id);
$('run').onclick = () => {
  $('run').disabled = true;
  const w = new Worker('eval.js' + location.search, { type: 'module' });
  w.onmessage = ({ data: d }) => { if (d.s) $('s').textContent = d.s; if (d.out) $('out').textContent = d.out; };
  w.onerror = e => { $('s').textContent = 'Stopped: ' + e.message; };
  w.postMessage(0);
};
