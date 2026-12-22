// Trabalhador: rasteriza as peças em uma direção e conta quantos pixels de cada peça ficam visíveis.
import { workerData, parentPort } from 'node:worker_threads'
const { pos: sp, idx: si, malhas, dirs, passo } = workerData
const P = new Float32Array(sp), I = new Uint32Array(si), PX = passo
const N = P.length / 3
const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N)
export const base = (d) => {
  const up = Math.abs(d[1]) > 0.95 ? [0, 0, d[1] > 0 ? -1 : 1] : [0, 1, 0]
  let r = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]
  const l = Math.hypot(...r); r = r.map((x) => x / l)
  const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]
  return [r, u]
}
let W, H, x0, y0
function projeta(d) {
  const [r, u] = base(d); let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9
  for (let i = 0; i < N; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    const a = (X[i] = x * r[0] + y * r[1] + z * r[2]), b = (Y[i] = x * u[0] + y * u[1] + z * u[2]); Z[i] = x * d[0] + y * d[1] + z * d[2]
    if (a < ax) ax = a; if (a > bx) bx = a; if (b < ay) ay = b; if (b > by) by = b
  }
  x0 = ax - 1; y0 = ay - 1; W = Math.ceil((bx - ax + 2) / PX); H = Math.ceil((by - ay + 2) / PX)
  for (let i = 0; i < N; i++) { X[i] = (X[i] - x0) / PX; Y[i] = (Y[i] - y0) / PX }
}
function tri(m, fn) {
  for (let q = m.i0; q < m.i0 + m.in; q += 3) {
    const a = I[q], b = I[q + 1], c = I[q + 2]
    const ax = X[a], ay = Y[a], bx = X[b], by = Y[b], cx = X[c], cy = Y[c]
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (Math.abs(area) < 1e-7) continue
    const mx = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Mx = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
    const my = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), My = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
    const ia = 1 / area
    for (let y = my; y <= My; y++) for (let x = mx; x <= Mx; x++) {
      const px = x + 0.5, py = y + 0.5
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia; if (w0 < 0) continue
      const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia; if (w1 < 0) continue
      const w2 = 1 - w0 - w1; if (w2 < 0) continue
      fn(y * W + x, w0 * Z[a] + w1 * Z[b] + w2 * Z[c])
    }
  }
}
const pinta = (z, ms) => { for (const k of ms) tri(malhas[k], (p, d) => { if (d > z[p]) z[p] = d }) }
parentPort.on('message', ({ di, grupos, testes, pinos }) => {
  projeta(dirs[di])
  const zs = grupos.map((g) => {
    const z = g.sobre === undefined ? new Float32Array(W * H).fill(-1e9) : null
    return z ? (pinta(z, g.ms), z) : null
  })
  grupos.forEach((g, i) => { if (!zs[i]) { zs[i] = zs[g.sobre].slice(); pinta(zs[i], g.ms) } })
  // Para cada peça: área total e área visível contra cada grupo pedido.
  const marca = new Int32Array(W * H), topo = new Float32Array(W * H), out = []
  let s = 0
  for (const t of testes) {
    s++; const px = []
    for (const k of t.ms) tri(malhas[k], (p, d) => { if (marca[p] !== s) { marca[p] = s; topo[p] = d; px.push(p) } else if (d > topo[p]) topo[p] = d })
    const vis = t.gs.map((g) => { let n = 0; for (const p of px) if (topo[p] >= zs[g][p] - 0.12) n++; return n * PX * PX })
    out.push([px.length * PX * PX, ...vis])
  }
  const [r, u] = base(dirs[di])
  const pv = (pinos ?? []).map((q) => {
    const [x, y, z] = q.p, a = Math.floor((x * r[0] + y * r[1] + z * r[2] - x0) / PX), b = Math.floor((x * u[0] + y * u[1] + z * u[2] - y0) / PX), d = x * dirs[di][0] + y * dirs[di][1] + z * dirs[di][2]
    let m = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (d >= zs[q.g][(b + j) * W + a + i] - 0.25) m++
    return m / 9
  })
  parentPort.postMessage({ di, out, pv })
})
