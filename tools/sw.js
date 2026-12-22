// Funciona sem internet. O build preenche a versão e a lista de arquivos (veja vite.config.ts).
const APP = 'anatomys-app-__VERSAO__', ATLAS = 'anatomys-atlas', V = '__ATLAS__', ARQUIVOS = __ARQUIVOS__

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
