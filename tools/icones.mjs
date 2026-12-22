// Ícone do app: corte transversal de um membro (pele, músculo, osso), com um compartimento destacado.
// Uso: node tools/icones.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const COR = { fundo: '#14302b', pele: '#e3b69b', musculo: '#b9604f', alvo: '#8a63f7', osso: '#f3ead5', medula: '#d9a06f' }
const O = [0.515, 0.525], C = [0.5, 0.5], R = { pele: 0.345, musculo: 0.305, vao: 0.012, osso: 0.125, medula: 0.062 }
const SEPTOS = [-100, 15, 140].map((g) => (g * Math.PI) / 180) // o alvo fica entre os dois primeiros
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const T = Object.fromEntries(Object.entries(COR).map(([k, v]) => [k, rgb(v)]))
function cor(x, y) {
  const d = Math.hypot(x - C[0], y - C[1]), e = Math.hypot(x - O[0], y - O[1])
  if (d > R.pele) return T.fundo
  if (e < R.medula) return T.medula
  if (e < R.osso) return T.osso
  if (d > R.musculo) return T.pele
  const a = Math.atan2(y - O[1], x - O[0])
  for (const s of SEPTOS) { const c = Math.cos(s), n = Math.sin(s), u = (x - O[0]) * c + (y - O[1]) * n, v = Math.abs((x - O[0]) * n - (y - O[1]) * c); if (u > 0 && v < R.vao) return T.pele }
  if (e < R.osso + R.vao * 2) return T.pele
  return a > SEPTOS[0] && a < SEPTOS[1] ? T.alvo : T.musculo
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const bloco = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), k = Buffer.alloc(4); n.writeUInt32BE(d.length); k.writeUInt32BE(crc(b)); return Buffer.concat([n, b, k]) }
function png(n, escala = 1) {
  const S = 5, l = Buffer.alloc((n * 3 + 1) * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const s = [0, 0, 0]
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) { const c = cor(((i + (a + 0.5) / S) / n - 0.5) / escala + 0.5, ((j + (b + 0.5) / S) / n - 0.5) / escala + 0.5); s[0] += c[0]; s[1] += c[1]; s[2] += c[2] }
    for (let k = 0; k < 3; k++) l[j * (n * 3 + 1) + 1 + i * 3 + k] = Math.round(s[k] / (S * S))
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', h), bloco('IDAT', deflateSync(l, { level: 9 })), bloco('IEND', Buffer.alloc(0))])
}
for (const [f, n, e] of [['icone-180.png', 180, 1.12], ['icone-192.png', 192, 1.12], ['icone-512.png', 512, 1.12], ['icone-mascara-512.png', 512, 1]]) writeFileSync(new URL('../public/' + f, import.meta.url), png(n, e))
const p = (r, a) => `${(O[0] + r * Math.cos(a)) * 100} ${(O[1] + r * Math.sin(a)) * 100}`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="23" fill="${COR.fundo}"/><g transform="translate(50 50) scale(1.16) translate(-50 -50)"><circle cx="50" cy="50" r="${R.pele * 100}" fill="${COR.pele}"/><clipPath id="m"><circle cx="50" cy="50" r="${R.musculo * 100}"/></clipPath><g clip-path="url(#m)"><circle cx="50" cy="50" r="${R.musculo * 100}" fill="${COR.musculo}"/><path d="M${O[0] * 100} ${O[1] * 100}L${p(0.5, SEPTOS[0])}A50 50 0 0 1 ${p(0.5, SEPTOS[1])}Z" fill="${COR.alvo}"/><path d="${SEPTOS.map((s) => `M${O[0] * 100} ${O[1] * 100}L${p(0.5, s)}`).join('')}" stroke="${COR.pele}" stroke-width="${R.vao * 200}"/></g><circle cx="${O[0] * 100}" cy="${O[1] * 100}" r="${(R.osso + R.vao * 2) * 100}" fill="${COR.pele}"/><circle cx="${O[0] * 100}" cy="${O[1] * 100}" r="${R.osso * 100}" fill="${COR.osso}"/><circle cx="${O[0] * 100}" cy="${O[1] * 100}" r="${R.medula * 100}" fill="${COR.medula}"/></g></svg>`
writeFileSync(new URL('../public/icone.svg', import.meta.url), svg.replace(/(\d+\.\d{2})\d+/g, '$1'))
