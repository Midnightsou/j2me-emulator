const VM_CACHE_NAME = 'j2me-vm-runtime-v1';
const CORE_VM_ASSETS = [
  '/standalone-vm/index.html',
  '/standalone-vm/j2me-player-bridge.js',
  '/standalone-vm/bld/main-all.js',
  '/standalone-vm/bld/classes.jar.js',
];

let precachePromise = null;

export function warmVmRuntimeCache() {
  if (typeof caches === 'undefined') return Promise.resolve();
  if (precachePromise) return precachePromise;

  precachePromise = (async () => {
    try {
      const cache = await caches.open(VM_CACHE_NAME);
      await Promise.all(
        CORE_VM_ASSETS.map(async (url) => {
          const hit = await cache.match(url);
          if (!hit) {
            const res = await fetch(url);
            if (res.ok) await cache.put(url, res.clone());
          }
        })
      );
    } catch {}
  })();

  return precachePromise;
}
