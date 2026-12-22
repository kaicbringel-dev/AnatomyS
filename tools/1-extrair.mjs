// Passo 1: lê um FBX do Z-Anatomy, junta vértices, simplifica a malha e grava peças em cache.
// uso: node tools/1-extrair.mjs <arquivo.fbx> <pasta-cache>
import { writeFileSync, mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { Vector3 } from 'three'
import { MeshoptSimplifier as S } from 'meshoptimizer'
import { loadFbx } from './fbx.mjs'

const [, , file, out] = process.argv
await S.ready
mkdirSync(out, { recursive: true })
const name = basename(file, '.fbx')

// Erro máximo tolerado na simplificação, em cm.
const ERRO = { SkeletalSystem100: 0.03, MuscularSystem100: 0.05, CardioVascular41: 0.035, NervousSystem100: 0.035, VisceralSystem100: 0.05, Joints100: 0.03, LymphoidOrgans100: 0.04, Regions_of_human_body100: 0.02 }[name] ?? 0.03

// Tecido por vértice: 0 base, 1 tendão, 2 cartilagem, 3 raiz do dente, 4 fáscia, 5 mucosa/ligamento, 6 unha, 7 pelo
const tecido = (m) =>
  /^Tendon/.test(m) ? 1 : /^Cartilage/.test(m) ? 2 : /^Teeth-roots/.test(m) ? 3 : /^Fascia/.test(m) ? 4 : /^Ligament/.test(m) ? 5 : /^Nail/.test(m) ? 6 : /^Black/.test(m) ? 7 : 0

const g = loadFbx(file)
const partes = [], linhas = [], pos = [], nor = [], tec = [], idx = []
let vBase = 0, iBase = 0
const v = new Vector3()

function malha(o, nome, tipo, lado, path) {
  const ge = o.geometry, p = ge.attributes.position
  if (!p || p.count < 3) return
  const n = p.count, mats = [].concat(o.material), mt = new Uint8Array(n)
  for (const gr of ge.groups) mt.fill(tecido(mats[gr.materialIndex]?.name ?? ''), gr.start, gr.start + gr.count)
  if (!ge.groups.length) mt.fill(tecido(mats[0]?.name ?? ''))
  const map = new Map(), P = [], T = [], K = [], kmap = new Map(), I = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)
    if (!Number.isFinite(v.x + v.y + v.z)) return
    const pk = Math.round(v.x * 500) + ',' + Math.round(v.y * 500) + ',' + Math.round(v.z * 500)
    const k = pk + '|' + mt[i]
    let j = map.get(k)
    if (j === undefined) {
      j = P.length / 3; map.set(k, j); P.push(v.x, v.y, v.z); T.push(mt[i])
      let kk = kmap.get(pk); if (kk === undefined) kmap.set(pk, (kk = kmap.size)); K.push(kk)
    }
    I[i] = j
  }
  const flip = o.matrixWorld.determinant() < 0
  let ind = []
  const N = new Float64Array(kmap.size * 3)
  for (let i = 0; i < n; i += 3) {
    let a = I[i], b = I[i + 1], c = I[i + 2]
    if (flip) [b, c] = [c, b]
    if (K[a] === K[b] || K[b] === K[c] || K[a] === K[c]) continue
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2]
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az
    const wx = P[c * 3] - ax, wy = P[c * 3 + 1] - ay, wz = P[c * 3 + 2] - az
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
    for (const q of [a, b, c]) { const k = K[q] * 3; N[k] += nx; N[k + 1] += ny; N[k + 2] += nz }
    ind.push(a, b, c)
  }
  if (!ind.length) return
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]) }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
  const erro = Math.min(tipo !== 'parte' ? 0.05 : /Spinal cord|Sense organs/.test(path.join()) && !/dura/.test(nome) ? 0.006 : ERRO, diag * 0.006)
  let [red] = S.simplify(new Uint32Array(ind), new Float32Array(P), 3, 0, erro, ['ErrorAbsolute'])
  if (red.length < 24) red = new Uint32Array(ind)
  const [remap, unicos] = S.compactMesh(red)
  const tmp = new Array(unicos)
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) tmp[remap[i]] = i
  for (const i of tmp) {
    const k = K[i] * 3, l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1
    pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(N[k] / l, N[k + 1] / l, N[k + 2] / l); tec.push(T[i])
  }
  for (const i of red) idx.push(i)
  partes.push({ nome, tipo, lado, path, mat: mats.map((m) => m.name), v0: vBase, vn: unicos, i0: iBase, in: red.length, lo, hi, orig: n / 3 })
  vBase += unicos; iBase += red.length
}

function visita(o, path) {
  const cru = o.userData.originalName ?? o.name
  const m = cru.match(/^(.*?)\.([oe]\d*[lr]?|[a-z]|[lr])$/)
  const nome = (m ? m[1] : cru).trim(), suf = m?.[2] ?? ''
  if (!/^(Cross Section|Lymph node$)/.test(cru)) {
    if (o.isMesh && /^[ji]$/.test(suf)) {
      // Linha indicadora: a ponta mais distante do rótulo marca o acidente anatômico.
      const q = o.getWorldPosition(new Vector3()), p = o.geometry.attributes.position
      let d = -1, ponta = null
      if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const e = v.distanceTo(q); if (e > d) { d = e; ponta = v.toArray() } }
      if (ponta && d > 0) linhas.push({ nome, pai: path.at(-2) ?? '', path, rotulo: q.toArray(), ponta })
    } else if (o.isMesh && (suf === '' || suf === 'l' || suf === 'r')) malha(o, nome, 'parte', suf, path)
    else if (o.isMesh && /^[oe]\d*[lr]?$/.test(suf)) malha(o, nome, suf[0] === 'o' ? 'origem' : 'insercao', suf.at(-1), path)
  }
  for (const c of o.children) visita(c, [...path, cru])
}
visita(g, [])

const buf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
writeFileSync(join(out, name + '.bin'), Buffer.concat([buf(new Float32Array(pos)), buf(new Float32Array(nor)), buf(new Uint32Array(idx)), buf(new Uint8Array(tec))]))
writeFileSync(join(out, name + '.json'), JSON.stringify({ nv: vBase, ni: iBase, partes, linhas }))
const soma = (t) => partes.filter((p) => p.tipo === t || (t === 'ins' && p.tipo !== 'parte')).reduce((s, p) => s + p.in / 3, 0)
console.log(name, 'peças', partes.length, 'tri', Math.round(soma('parte')), 'inserções', Math.round(soma('ins')), 'de', Math.round(partes.reduce((s, p) => s + p.orig, 0)), 'vért', vBase, 'linhas', linhas.length)
