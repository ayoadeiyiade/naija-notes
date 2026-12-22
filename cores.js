// Registers sw.js and reloads once, before anything is open. Without it the app still works, only slower.
if (!crossOriginIsolated && isSecureContext && 'serviceWorker' in navigator) {
  const again = () => { try { if (sessionStorage.cores) return; sessionStorage.cores = 1; } catch { return; } location.reload(); };
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (navigator.serviceWorker.controller) again(); else navigator.serviceWorker.addEventListener('controllerchange', again, { once: true }); }).catch(() => {});
}
