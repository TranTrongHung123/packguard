import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

// Cache only the versioned application shell. Auth/API/video URLs are never intercepted.
export function pwaShell(): Plugin {
  return {
    name: 'packguard-pwa-shell', apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((name) => /\.(js|css)$/.test(name)).map((name) => `/${name}`)
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      const precache = JSON.stringify(['/index.html', '/manifest.webmanifest', '/app-icon.svg', ...files])
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE = 'packguard-shell-${version}';
const FILES = ${precache};
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('packguard-shell-') && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html'))));
  } else if (FILES.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
  }
});
` })
    },
  }
}
