// Funciona sem internet. O build preenche a versão e a lista de arquivos (veja vite.config.ts).
const APP = 'anatomys-app-136ae99137', ATLAS = 'anatomys-atlas', V = 'a49bc05e', ARQUIVOS = ["./","assets/atkinson-hyperlegible-next-latin-ext-wght-italic-Cigfgs4r.woff2","assets/atkinson-hyperlegible-next-latin-ext-wght-normal-C6vrW8VD.woff2","assets/atkinson-hyperlegible-next-latin-wght-italic-DC5MiAaX.woff2","assets/atkinson-hyperlegible-next-latin-wght-normal-BcXVPD7q.woff2","assets/index-CA5TivZy.js","assets/index-GB9qGwmw.css","atlas/atlas.json","icone-180.png","icone-192.png","icone-512.png","icone-mascara-512.png","icone.svg","manifest.webmanifest"]

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))))
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('anatomys-app-') && k !== APP) await caches.delete(k)
    const c = await caches.open(ATLAS)
    for (const r of await c.keys()) if (new URL(r.url).searchParams.get('v') !== V) await c.delete(r)
    await self.clients.claim()
  })())
})
// A página pede a troca logo ao abrir, antes de começar uma rodada.
self.addEventListener('message', (e) => { if (e.data === 'atualiza') self.skipWaiting() })

self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return
  if (u.pathname.endsWith('.bin')) { e.respondWith(modelo(r)); return }
  const alvo = r.mode === 'navigate' ? './' : r
  e.respondWith(caches.open(APP).then((c) => c.match(alvo, { ignoreSearch: true, ignoreVary: true })).then((x) => x || fetch(r)))
})
async function modelo(r) {
  const c = await caches.open(ATLAS), x = await c.match(r, { ignoreVary: true })
  if (x) return x
  const n = await fetch(r)
  if (n.ok && n.status === 200) await c.put(r, n.clone()).catch(() => {})
  return n
}
