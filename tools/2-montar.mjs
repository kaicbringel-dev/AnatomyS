// Passo 2: junta as peças extraídas, dá nomes em português, regiões, dicas e melhores ângulos,
// e grava os arquivos que o site carrega em public/atlas.
// uso: node --max-old-space-size=6000 tools/2-montar.mjs <pasta-cache> <pasta-do-TA2>
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { MeshoptEncoder as E } from 'meshoptimizer'
import { lerTA, nomear } from './nomes.mjs'
import { assinatura } from '../src/texto.ts'

const [, , cache, taDir] = process.argv
const aqui = new URL('.', import.meta.url).pathname.replace(/%20/g, ' ')
const saida = join(aqui, '../public/atlas')
const ta = lerTA(taDir)
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a)
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const linhasDe = (f) => readFileSync(join(aqui, f), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !/^#(?!cat)/.test(l))

// ---------- 1. Ler o cache ----------
const POS = [], NOR = [], TEC = [], IDX = [], malhas = [], LIN = []
let nv = 0
const IGNORA = /^(\?+x?|Thoracic lymph node|Eyeball'|External ear'|Central canal'|External axis of eyeball)$/
for (const f of readdirSync(cache).filter((x) => x.endsWith('.json'))) {
  const j = JSON.parse(readFileSync(join(cache, f))), b = readFileSync(join(cache, f.replace('.json', '.bin')))
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  const p = new Float32Array(ab, 0, j.nv * 3), n = new Float32Array(ab, j.nv * 12, j.nv * 3), ix = new Uint32Array(ab, j.nv * 24, j.ni), t = new Uint8Array(ab, j.nv * 24 + j.ni * 4, j.nv)
  const arq = f.replace(/\d*\.json/, '')
  for (const q of j.partes) {
    if (IGNORA.test(q.nome)) continue
    malhas.push({ nome: q.nome, tipo: q.tipo, lado: q.lado, path: q.path, mat: q.mat, arq, lo: q.lo, hi: q.hi, P: p.subarray(q.v0 * 3, (q.v0 + q.vn) * 3), N: n.subarray(q.v0 * 3, (q.v0 + q.vn) * 3), T: t.subarray(q.v0, q.v0 + q.vn), I: ix.subarray(q.i0, q.i0 + q.in) })
  }
  for (const l of j.linhas) LIN.push({ ...l, arq })
}
log('malhas', malhas.length, 'linhas', LIN.length)

// ---------- 2. Sistema e categoria de cada malha ----------
const cam = (m) => m.path.join('>')
function classifica(m) {
  const c = cam(m)
  if (m.tipo !== 'parte') return ['insercoes', null]
  switch (m.arq) {
    case 'SkeletalSystem': return ['ossos', 'ossos']
    case 'Joints': return ['articulacoes', 'articulacoes']
    case 'MuscularSystem': return /Bursae|Tendon sheaths|Fasciae\.g/.test(c) && !/retinaculum/i.test(m.nome) || /ursa|heath|fascia$|septum/.test(m.nome) && !/Tensor/.test(m.nome) ? ['fascias', 'musculos'] : ['musculos', 'musculos']
    case 'CardioVascular': return />Heart/.test(c) || m.path[2] === 'Heart.g' ? ['orgaos', 'orgaos'] : /Venous/.test(c) ? ['veias', 'veias'] : ['arterias', 'arterias']
    case 'NervousSystem': return /Sense organs/.test(c) ? ['sentidos', 'sentidos'] : /Central nervous/.test(c) ? ['encefalo', 'encefalo'] : ['nervos', 'nervos']
    case 'VisceralSystem': return ['orgaos', 'orgaos']
    case 'LymphoidOrgans': return m.nome === 'Spleen' ? ['orgaos', 'orgaos'] : ['linfaticos', 'linfaticos']
    default: return ['superficie', 'superficie']
  }
}
for (const m of malhas) {
  [m.sis, m.cat] = classifica(m)
  m.c = [0, 1, 2].map((i) => (m.lo[i] + m.hi[i]) / 2)
  if (m.lado) m.lado = m.c[0] > 0.02 ? 'l' : m.c[0] < -0.02 ? 'r' : m.lado   // x+ é a esquerda do corpo
}

// ---------- 3. Conceitos (itens de estudo) ----------
const itens = [], porChave = new Map(), porId = new Map()
const semNome = new Set()
function novo(o) {
  let id = o.id ?? slug(o.en), k = 2
  while (porId.has(id)) id = slug(o.en) + '-' + (porId.has(slug(o.en) + '-' + o.cat) ? k++ : o.cat)
  const it = { syn: [], dica: '', nota: '', reg: [], pinos: undefined, ms: [], niv: 0, ...o, id }
  itens.push(it); porId.set(id, it); return it
}
for (const [k, m] of malhas.entries()) {
  m.k = k
  if (m.tipo !== 'parte') continue
  const ch = m.cat + '|' + m.nome
  let it = porChave.get(ch)
  if (!it) {
    const n = nomear(m.nome, ta, m.arq === 'LymphoidOrgans')
    if (!n.pt) { semNome.add(m.nome); }
    it = novo({ en: m.nome, pt: n.pt ?? m.nome, la: n.la, syn: n.syn, cat: m.cat, sis: m.sis, path: m.path, quiz: !!n.pt })
    porChave.set(ch, it)
  }
  it.ms.push(k); m.it = it
}
for (const l of linhasDe('compostos.txt')) {
  const [id, nomes, la, cat, niv, pecas] = l.split('~').map((x) => x.trim())
  const [pt, ...syn] = nomes.split('|')
  const pc = pecas.split(';').map((en) => { const q = [...['ossos', 'musculos', 'arterias', 'veias', 'nervos', 'orgaos', 'encefalo', 'articulacoes', 'linfaticos', 'sentidos', 'superficie']].map((c) => porChave.get(c + '|' + en.trim())).find(Boolean); if (!q) console.log('  composto', id, 'sem peça', en); return q }).filter(Boolean)
  novo({ id, en: id, pt, syn, la, cat, sis: pc[0].sis, niv: +niv, ms: pc.flatMap((q) => q.ms), pecas: pc.map((q) => q.id), path: pc[0].path, quiz: true, composto: true })
  porChave.set(cat + '|' + id, porId.get(id))
}
// Acidentes: linhas indicadoras presas a uma peça.
const porCru = new Map(malhas.filter((m) => m.tipo === 'parte').map((m) => [m.arq + '|' + m.nome + '|' + (m.path.length ? '' : '') + (m.lado || ''), m]))
const GEN = /^(Tuberosity|Head|Body|Base|Neck|Shaft) of (phalanx|metacarpal|metatarsal)/
let fora = 0
for (const l of LIN) {
  const mm = l.pai.match(/^(.*?)\.([lr])$/), nome = mm ? mm[1] : l.pai
  if (IGNORA.test(l.nome)) continue
  const lado = l.ponta[0] > 0.02 ? 'l' : 'r'
  const pai = porCru.get(l.arq + '|' + nome + '|') ?? porCru.get(l.arq + '|' + nome + '|' + lado) ?? porCru.get(l.arq + '|' + nome + '|' + (mm?.[2] ?? ''))
  if (!pai) { fora++; continue }
  // Encosta a ponta no vértice mais próximo e pega a normal dali.
  let bd = 1e9, bi = 0
  for (let i = 0; i < pai.P.length; i += 3) { const d = (pai.P[i] - l.ponta[0]) ** 2 + (pai.P[i + 1] - l.ponta[1]) ** 2 + (pai.P[i + 2] - l.ponta[2]) ** 2; if (d < bd) { bd = d; bi = i } }
  if (Math.sqrt(bd) > 2.5) { fora++; continue }
  const cat = pai.cat === 'ossos' ? 'acidentes' : pai.cat, ch = cat + '|' + l.nome
  let it = porChave.get(ch)
  if (it && !it.pinos || porChave.has('ossos|' + l.nome) || /^(Atlas|Typical |Vertebra$|(Cervical|Thoracic|Lumbar) vertebra$|Rib$)/.test(l.nome)) continue // já existe como peça própria
  if (!it) {
    const n = nomear(l.nome, ta, false)
    if (!n.pt) semNome.add(l.nome)
    it = novo({ en: l.nome, pt: n.pt ?? l.nome, la: n.la, syn: n.syn, cat, sis: pai.sis, path: pai.path, quiz: !!n.pt && !GEN.test(l.nome), pinos: [] })
    porChave.set(ch, it)
  }
  it.pinos.push({ p: [pai.P[bi], pai.P[bi + 1], pai.P[bi + 2]], n: [pai.N[bi], pai.N[bi + 1], pai.N[bi + 2]], m: pai.k })
}
log('itens', itens.length, 'com pino', itens.filter((i) => i.pinos).length, 'linhas fora', fora, 'sem nome', [...semNome].join('; '))

// ---------- 4. Textos de estudo ----------
const NIVEL = new Map(); let faltas = []
const acha = (en, cat) => porChave.get(cat + '|' + en) ?? null
for (const l of linhasDe('musculos.txt')) {
  const [en, niv, o, i, n, a, nota] = l.split('~').map((x) => x.trim())
  const it = acha(en, 'musculos'); if (!it) { faltas.push(en); continue }
  it.niv = +niv; it.oina = [o, i, n, a]; it.nota = nota ?? ''; NIVEL.set(it.id, 1)
}
let cat = ''
for (const l of linhasDe('dicas.txt')) {
  if (l.startsWith('#cat')) { cat = l.slice(5).trim(); continue }
  const [en, niv, dica, nota] = l.split('~').map((x) => x.trim())
  const it = acha(en, cat) ?? itens.find((x) => x.en === en); if (!it) { faltas.push(cat + '|' + en); continue }
  it.niv = +niv; it.dica = dica ?? ''; it.nota = nota ?? ''; NIVEL.set(it.id, 1)
}
if (faltas.length) console.log('  textos sem estrutura:', faltas.join('; '))

// ---------- 5. Regiões ----------
const REG = ['cabeca', 'pescoco', 'torax', 'abdome', 'pelve', 'dorso', 'braco', 'antebraco', 'mao', 'coxa', 'perna', 'pe']
const R = Object.fromEntries(REG.map((r, i) => [r, i]))
function regOsso(m) {
  const n = m.nome, c = cam(m)
  if (/Hyoid|Laryngeal/.test(n + c)) return ['pescoco']
  if (/Cranium|Teeth|Extracranial|Nasal cart|Auditory/.test(c)) return ['cabeca']
  if (/Cervical vert/.test(c)) return ['pescoco', 'dorso']
  if (/Thoracic vert/.test(c)) return ['torax', 'dorso']
  if (/Lumbar vert/.test(c)) return ['abdome', 'dorso']
  if (/Sacrum|Coccyx/.test(n)) return ['pelve', 'dorso']
  if (/Hip bone/.test(n)) return ['pelve', 'coxa']
  if (/Thoracic skeleton/.test(c)) return ['torax']
  if (/Femur/.test(n)) return ['coxa']; if (/Patella/.test(n)) return ['coxa', 'perna']
  if (/Tibia|Fibula/.test(n)) return ['perna']; if (/lower limb/.test(c)) return ['pe']
  if (/Clavicle/.test(n)) return ['braco', 'torax']; if (/Scapula/.test(n)) return ['braco', 'dorso']
  if (/Humerus/.test(n)) return ['braco']; if (/Radius|Ulna/.test(n)) return ['antebraco']
  if (/upper limb/.test(c)) return ['mao']
  return []
}
// Campo de regiões: vértices dos ossos em uma grade.
const G = 2, gk = (x, y, z) => (Math.floor(x / G) + 200) * 1e6 + (Math.floor(y / G) + 200) * 1e3 + Math.floor(z / G) + 200
const grade = new Map()
for (const m of malhas) {
  if (m.sis !== 'ossos') continue
  m.reg = regOsso(m)
  for (let i = 0; i < m.P.length; i += 9) { const k = gk(m.P[i], m.P[i + 1], m.P[i + 2]); let a = grade.get(k); if (!a) grade.set(k, (a = [])); a.push(m.P[i], m.P[i + 1], m.P[i + 2], m.k) }
}
function ossoPerto(x, y, z, max = 9) {
  let bd = 1e9, bm = -1
  for (let r = 0; r <= max; r++) {
    if (bm >= 0 && Math.sqrt(bd) < (r - 1) * G) break
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
      if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue
      const g = grade.get(gk(x + a * G, y + b * G, z + c * G)); if (!g) continue
      for (let i = 0; i < g.length; i += 4) { const d = (g[i] - x) ** 2 + (g[i + 1] - y) ** 2 + (g[i + 2] - z) ** 2; if (d < bd) { bd = d; bm = g[i + 3] } }
    }
  }
  return [bm, Math.sqrt(bd)]
}
const LIMITES = [
  [/lower limb|Femoral artery|Femoral vein|Great saphenous|Small saphenous|Popliteal/, ['coxa', 'perna', 'pe']],
  [/Sciatic|[Ss]ural |[Ff]ibular (nerve|vein|artery)|[Tt]ibial (nerve|vein|artery)|[Pp]lantar|Saphenous|saphenous|Femoral nerve|[Ff]emoral cutaneous|cutaneous nerve of (thigh|foot)/, ['coxa', 'perna', 'pe']],
  [/upper limb|Axillary (artery|vein)|Brachial (artery|vein)|Cephalic vein|Basilic vein/, ['braco', 'antebraco', 'mao']],
]
function regiaoDe(m) {
  if (m.sis === 'ossos') return m.reg
  const c = cam(m) + '>' + m.nome
  if (m.arq === 'VisceralSystem' || m.sis === 'orgaos') {
    if (/Heart|Lungs|Bronch|bronch|Pleura/.test(c)) return ['torax']
    if (/Trachea|Oesophagus/.test(m.nome)) return ['pescoco', 'torax']
    if (/Thyroid|Parathyroid|parathyroid|Larynx|Laryngo|Oropharynx/.test(c)) return ['pescoco']
    if (/Mouth|Nose|Pineal|Hypophysis|Nasopharynx/.test(c)) return ['cabeca']
    if (/genital|bladder|Urethra/.test(c)) return ['pelve']
    if (/Sigmoid/.test(m.nome)) return ['abdome', 'pelve']
    return ['abdome']
  }
  if (m.sis === 'encefalo') return /Spinal cord|Spinal dura/.test(c) ? ['dorso'] : ['cabeca']
  if (m.sis === 'sentidos') return ['cabeca']
  if (m.arq === 'MuscularSystem') {
    if (/Muscles of head|Fasciae of head/.test(c)) return ['cabeca']
    if (/Muscles of neck|Cervical fasciae/.test(c)) return ['pescoco']
    if (/Suboccipital|colli/.test(c)) return ['pescoco', 'dorso']
    if (/Trapezius|trapezius|Levator scap|Rhomboid|Latissimus/.test(c)) return ['dorso', 'braco']
    if (/Dorsal part|Thoracolumbar/.test(c)) return ['dorso']
    if (/Pectoral|pectoral|Subclavius|Serratus anterior/.test(m.nome)) return ['torax', 'braco']
    if (/Diaphragm/.test(m.nome)) return ['torax', 'abdome']
    if (/Thoracic part|Fasciae of thorax/.test(c)) return ['torax']
    if (/Abdominal part|Fasciae of abdomen/.test(c)) return ['abdome']
    if (/Pelvic part/.test(c)) return ['pelve']
    if (/Iliopsoas/.test(c)) return ['abdome', 'coxa']
  }
  if (m.sis === 'articulacoes') {
    if (/Joints of skull/.test(c)) return ['cabeca']; if (/Laryngeal/.test(c)) return ['pescoco']
    if (/pelvic girdle/.test(c)) return ['pelve']; if (/Thoracic joints/.test(c)) return ['torax']
    if (/vertebral column/.test(c)) return ['dorso']
  }
  if (m.sis === 'superficie') {
    if (/Regions of head|Hairs of|Eyelash/.test(c)) return ['cabeca']; if (/Regions of neck/.test(c)) return ['pescoco']
    if (/Regions of thorax/.test(c)) return ['torax']; if (/Regions of abdomen/.test(c)) return ['abdome']
    if (/Regions of back/.test(c)) return ['dorso']; if (/perineum|Pubic/.test(c)) return ['pelve']
  }
  if (m.sis === 'linfaticos') {
    if (/nodes of neck/.test(c)) return ['pescoco']; if (/nodes of head|Pharyngeal/.test(c)) return ['cabeca']
    if (/Thoracic lymph|Thymus/.test(c)) return ['torax']; if (/Abdominal lymph/.test(c)) return ['abdome']; if (/Pelvic lymph/.test(c)) return ['pelve']
  }
  if (/Arteries of heart|Cardiac veins|Pulmonary (arteries|veins)/.test(c)) return ['torax']
  if (/Brain|Cranial nerves/.test(c) && !/Vagus/.test(c)) return /Accessory nerve/.test(c) ? ['pescoco'] : ['cabeca']
  if (/(trunk|cord|root)s? of brachial plexus/i.test(m.nome)) return ['pescoco', 'braco']
  let so = LIMITES.find(([r]) => r.test(c))?.[1]
  const h = new Float64Array(12), n = m.P.length / 3, st = Math.max(1, Math.floor(n / 160)); let tot = 0
  for (let i = 0; i < n; i += st) {
    const x = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2], [b, d] = ossoPerto(x, y, z); if (b < 0) continue
    let r = malhas[b].reg[0]
    // Costelas e vértebras baixas cercam o abdome: por dentro e abaixo do diafragma é abdome.
    if (r === 'torax' && y < 118 && Math.abs(x) < 13 && d > 0.6 && !/ntercostal|Subcostal|Azygos|azygos|Thoracic aorta|Thoracic duct/.test(m.nome)) r = 'abdome'
    if (malhas[b].nome === 'Hip bone' && Math.abs(x) > 8 && y < 93) r = 'coxa'
    if (malhas[b].nome === 'Femur' && Math.abs(x) < 6 && y > 80) r = 'pelve'
    if (so && !so.includes(r)) { r = so[0] === 'coxa' ? (y > 50 ? 'coxa' : y > 11 ? 'perna' : 'pe') : 'braco' }
    h[R[r]]++; tot++
  }
  const out = REG.filter((_, i) => h[i] / tot >= 0.28)
  return out.length ? out : [REG[h.indexOf(Math.max(...h))]]
}
for (const m of malhas) if (m.tipo === 'parte') m.reg = regiaoDe(m)
for (const it of itens) {
  const ms = it.pinos ? it.pinos.map((p) => p.m) : it.ms
  const cont = {}; for (const k of ms) for (const r of malhas[k].reg) cont[r] = (cont[r] ?? 0) + 1
  it.reg = REG.filter((r) => cont[r] >= Math.max(1, ms.length * (it.composto ? 0.25 : 0.4)))
}
log('regiões', REG.map((r) => r + ':' + itens.filter((i) => i.reg.includes(r)).length).join(' '))

// ---------- 6. Pais, vizinhos e dicas automáticas ----------
const porCaminho = new Map(malhas.filter((m) => m.tipo === 'parte').map((m) => [m.arq + '|' + m.nome, m.it]))
for (const it of itens) {
  if (it.composto || it.pinos) { if (it.pinos) it.pai = malhas[it.pinos[0].m].it.id; continue }
  const m = malhas[it.ms[0]]
  for (let i = m.path.length - 1; i >= 0; i--) {
    const q = m.path[i].replace(/\.[lrg]$/, ''), p = porCaminho.get(m.arq + '|' + q)
    if (p && p !== it && p.cat === it.cat) { it.pai = p.id; break }
  }
}
const min = (s) => (/^(N\.|M\.|A\.|V\.)/.test(s) ? s : s[0].toLowerCase() + s.slice(1))
const PAL = new Set('do da de dos das e o a os as em no na nos nas ao osso musculo musculos arteria veia nervo ligamento ramo ramos parte direito direita esquerdo esquerda articulacao linfonodos superior inferior anterior posterior medial lateral mao pe coxa perna braco antebraco cabeca pescoco'.split(' '))
const chaves = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !PAL.has(w))
const entrega = (dica, it) => { const r = chaves(it.pt); const d = chaves(dica); return r.some((w) => d.some((x) => x.slice(0, 5) === w.slice(0, 5))) }
const NREG = { cabeca: 'na cabeça', pescoco: 'no pescoço', torax: 'no tórax', abdome: 'no abdome', pelve: 'na pelve', dorso: 'no dorso', braco: 'no ombro ou no braço', antebraco: 'no antebraço', mao: 'na mão', coxa: 'no quadril ou na coxa', perna: 'na perna', pe: 'no pé' }
// Peças vizinhas (amostras de vértices em grade fina)
const viz = new Map(), g2 = (x, y, z) => (Math.floor(x) + 200) * 1e6 + (Math.floor(y) + 200) * 1e3 + Math.floor(z) + 200
for (const m of malhas) if (m.tipo === 'parte' && !['superficie', 'fascias'].includes(m.sis)) { const v = new Set(); for (let i = 0; i < m.P.length; i += 3) v.add(g2(m.P[i], m.P[i + 1], m.P[i + 2])); for (const k of v) { let a = viz.get(k); if (!a) viz.set(k, (a = [])); a.push(m.k) } }
function vizinhos(it, cats, n = 2) {
  const c = new Map(), k0 = it.pinos ? null : it.ms.find((k) => malhas[k].lado !== 'l') ?? it.ms[0]
  const P = it.pinos ? Float32Array.from(it.pinos[0].p) : malhas[k0].P, st = Math.max(3, Math.floor(P.length / 900) * 3)
  for (let i = 0; i < P.length; i += st) for (const k of new Set([[0, 0, 0], [0.6, 0, 0], [-0.6, 0, 0], [0, 0.6, 0], [0, -0.6, 0], [0, 0, 0.6], [0, 0, -0.6]].flatMap(([a, b, d]) => viz.get(g2(P[i] + a, P[i + 1] + b, P[i + 2] + d)) ?? []))) { const o = malhas[k].it; if (o !== it && cats.includes(o.cat) && o.quiz && !it.pecas?.includes(o.id)) c.set(o, (c.get(o) ?? 0) + 1) }
  return [...c].sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((o) => !entrega(o.pt, it)).slice(0, n)
}
const lista = (a) => (a.length < 2 ? a[0] ?? '' : a.slice(0, -1).join(', ') + ' e ' + a.at(-1))
let autos = 0
for (const it of itens) {
  const nome = (o) => min(o.pt)
  const v = vizinhos(it, ['ossos']); it.viz = v.map((o) => o.id)
  if (it.dica || it.oina) continue
  autos++
  const p = porId.get(it.pai), onde = it.reg.length ? NREG[it.reg[0]] : 'no corpo', op = []
  if (it.pinos && p) op.push(`Fica em: ${nome(p)}.`)
  if (it.cat === 'arterias') { if (p) op.push(`É ramo de: ${nome(p)}.`); const f = itens.filter((x) => x.pai === it.id).slice(0, 2); if (f.length) op.push(`Dá origem a: ${lista(f.map(nome))}.`) }
  if (it.cat === 'veias' && p) op.push(`Drena para: ${nome(p)}.`)
  if (it.cat === 'nervos' && p) op.push(`É ramo de: ${nome(p)}.`)
  if (it.cat === 'articulacoes' && v.length > 1) op.push(`Fica entre estas peças: ${lista(v.map(nome))}.`)
  if (it.cat === 'linfaticos') { const a = vizinhos(it, ['arterias', 'veias'], 1); if (a.length) op.push(`Acompanha: ${nome(a[0])}.`) }
  if (it.cat === 'encefalo' || it.cat === 'orgaos' || it.cat === 'sentidos') { const a = vizinhos(it, [it.cat], 2); if (a.length) op.push(`Faz contato com: ${lista(a.map(nome))}.`) }
  if (it.cat === 'musculos') { const a = vizinhos(it, ['musculos'], 2); if (a.length) op.push(`Fica ${onde}, junto de: ${lista(a.map(nome))}.`) }
  if (v.length) op.push(`Fica ${onde}, perto de: ${lista(v.map(nome))}.`)
  op.push(`Fica ${onde}.`)
  it.dica = op.find((d) => !entrega(d, it)) ?? op.at(-1); it.auto = true
}
for (const it of itens) if (!it.auto && it.dica && entrega(it.dica, it)) console.log('  dica entrega a resposta:', it.pt, '|', it.dica)
log('dicas automáticas', autos)

// ---------- 7. Geometria única ----------
let totV = 0, totI = 0
for (const m of malhas) { m.v0 = totV; m.i0 = totI; totV += m.P.length / 3; totI += m.I.length }
const pos = new SharedArrayBuffer(totV * 12), idx = new SharedArrayBuffer(totI * 4)
{ const p = new Float32Array(pos), i = new Uint32Array(idx); for (const m of malhas) { p.set(m.P, m.v0 * 3); for (let k = 0; k < m.I.length; k++) i[m.i0 + k] = m.I[k] + m.v0 } }

// ---------- 8. Melhores ângulos ----------
const dirs = []
for (const y of [0, 1, -1]) for (const [x, z] of [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 0]]) { if (!x && !y && !z) continue; const l = Math.hypot(x, y, z); dirs.push([x / l, y / l, z / l]) }
const peso = dirs.map(([x, y, z]) => (Math.abs(y) > 0.99 ? (y > 0 ? 0.78 : 0.62) : y > 0.1 ? 0.88 : y < -0.1 ? 0.7 : (x === 0 || z === 0 ? 1 : 0.97)))
const nT = Math.min(availableParallelism() - 1, 8)
const ws = Array.from({ length: nT }, () => new Worker(new URL('./raster.mjs', import.meta.url), { workerData: { pos, idx, malhas: malhas.map((m) => ({ i0: m.i0, in: m.I.length })), dirs, passo: 0.1 } }))
function rodada(grupos, testes, pinos) {
  return new Promise((ok) => {
    const res = []; let prox = 0, feito = 0
    for (const w of ws) {
      w.removeAllListeners('message')
      const manda = () => { if (prox < dirs.length) w.postMessage({ di: prox++, grupos, testes, pinos }) }
      w.on('message', (m) => { res[m.di] = m; if (++feito === dirs.length) ok(res); else manda() }); manda()
    }
  })
}
const deSis = (...s) => malhas.filter((m) => m.tipo === 'parte' && s.includes(m.sis) && !/^(Pleura|Greater omentum|Mucosa of nasal|Hairs|Eyelashes|Pubic hairs|Spinal dura|Cauda equina)/.test(m.nome)).map((m) => m.k)
const casca = ['Falx cerebri', 'Tentorium cerebelli', 'Choroid plexus', 'Spinal dura']
const grupos = [
  { ms: deSis('ossos') }, { ms: deSis('musculos'), sobre: 0 }, { ms: deSis('articulacoes'), sobre: 0 },
  { ms: malhas.filter((m) => m.sis === 'encefalo' && !casca.includes(m.nome)).map((m) => m.k) }, { ms: deSis('orgaos') }, { ms: deSis('superficie') },
  { ms: deSis('arterias') }, { ms: deSis('veias') }, { ms: deSis('nervos') }, { ms: deSis('sentidos') }, { ms: deSis('linfaticos') },
]
const GS = { ossos: [0], musculos: [1, 0], articulacoes: [2], encefalo: [3], orgaos: [4], superficie: [5], arterias: [6], veias: [7], nervos: [8], sentidos: [9], linfaticos: [10] }
// Grupos menores de contexto: coração, árvore brônquica, segmentos do fígado, olho e orelha.
const GRUPOS = [[/^(CardioVascular).*Heart\.g/, null], [/Tracheobronchial tree/, null], [/Liver.*segment/i, /^Liver$/], [/Sense organs\.g.*Eye/, /acrimal/], [/Sense organs\.g.*Ear/, null], [/Male genital/, null]]
for (const it of itens) { const m = malhas[it.pinos ? it.pinos[0].m : it.ms[0]], c = m.arq + '>' + cam(m) + '>' + m.nome, g = GRUPOS.findIndex(([r, nao]) => r.test(c) && !(nao && nao.test(m.nome))); if (g >= 0) it.gr = g }
const interno = /leaflet|papillary|Vitreous|Zonular|chamber/
for (const [g] of GRUPOS.entries()) grupos.push({ ms: malhas.filter((m) => m.it?.gr === g && !interno.test(m.nome) && !/segment of eyeball/.test(m.nome)).map((m) => m.k) })
const foco = (it) => { const r = it.ms.filter((k) => malhas[k].lado !== 'l'); return r.length ? r : it.ms }
const comMalha = itens.filter((i) => !i.pinos)
const comPino = itens.filter((i) => i.pinos)
for (const it of comPino) it.pinos.sort((a, b) => (malhas[b.m].lado !== 'l') - (malhas[a.m].lado !== 'l') || a.p[0] - b.p[0])
// Pinos: contra o esqueleto (ou o sistema) inteiro e contra a peça sozinha.
const pais = [...new Set(comPino.flatMap((i) => i.pinos.map((p) => p.m)))]
const gPais = pais.map((k) => ({ ms: [k] }))
const pinosT = comPino.flatMap((it) => it.pinos.slice(0, 6).map((p) => ({ it, p })))
const r1 = await rodada(grupos, comMalha.map((it) => ({ ms: foco(it), gs: [...GS[it.cat], ...(it.gr >= 0 ? [11 + it.gr] : [])] })), pinosT.map(({ it, p }) => ({ p: p.p, g: GS[it.cat === 'acidentes' ? 'ossos' : it.cat][0] })))
log('visibilidade 1')
const lotes = []; for (let i = 0; i < gPais.length; i += 24) lotes.push(gPais.slice(i, i + 24))
const soloV = new Map()
for (const [li, lote] of lotes.entries()) {
  const sub = pinosT.filter(({ p }) => { const j = pais.indexOf(p.m); return j >= li * 24 && j < li * 24 + 24 })
  const r = await rodada(lote, [], sub.map(({ p }) => ({ p: p.p, g: pais.indexOf(p.m) - li * 24 })))
  sub.forEach((s, i) => soloV.set(s.p, dirs.map((_, d) => r[d].pv[i])))
}
log('visibilidade dos pinos')
comMalha.forEach((it, i) => {
  const gs = GS[it.cat], maxT = Math.max(...dirs.map((_, d) => r1[d].out[i][0]), 1e-6)
  const melhor = (g) => { let b = -1, s = -1; dirs.forEach((_, d) => { const o = r1[d].out[i], v = (o[1 + g] / maxT) * peso[d]; if (v > s) { s = v; b = d } }); const o = r1[b].out[i]; return { d: b, v: o[1 + g] / Math.max(o[0], 1e-6), a: o[1 + g] / maxT } }
  let m = melhor(0), ctx = 't'                       // t: com todo o sistema
  if (it.cat === 'musculos' && (m.v < 0.5 || m.a < 0.35)) { m = melhor(1); ctx = 'o' }  // o: só com os ossos
  if (it.gr >= 0 && (m.v < 0.5 || m.a < 0.4)) { const g = melhor(1); if (g.v >= 0.35 && g.a >= 0.25) { m = g; ctx = 'g' } } // g: só com o grupo
  if (m.v < 0.3 || m.a < 0.12) { ctx = 'f'; let b = 0, s = -1; dirs.forEach((_, d) => { const v = (r1[d].out[i][0] / maxT) * peso[d]; if (v > s) { s = v; b = d } }); m = { d: b, v: 1, a: 1 } } // f: fantasma
  // Osso do crânio visto por baixo confunde: melhor de lado ou de frente, com o crânio transparente.
  if (it.cat === 'ossos' && it.reg.includes('cabeca') && m.d >= 17) { ctx = 'f'; let b = 0, s = -1; for (let d = 0; d < 8; d++) { const v = r1[d].out[i][0] * (d === 2 || d === 6 ? 1.15 : 1); if (v > s) { s = v; b = d } } m = { d: b, v: 1, a: 1 }; console.log('  osso do crânio em fantasma:', it.pt, b) }
  it.vis = [m.d, ctx]; it.sup = melhor(0).a
})
// Cortes: medula em corte axial na altura cervical e olho em corte sagital.
const medula = malhas.find((m) => /^Spinal cord$/.test(m.nome)) ?? malhas.filter((m) => /Spinal cord/.test(cam(m))).sort((a, b) => b.P.length - a.P.length)[0]
{
  const Y = 138, lo = [1e9, 1e9], hi = [-1e9, -1e9]
  for (const m of malhas) if (m.sis === 'encefalo' && /Spinal cord/.test(cam(m)) && !/dura/.test(m.nome)) for (let i = 0; i < m.P.length; i += 3) if (Math.abs(m.P[i + 1] - Y) < 0.8) { lo[0] = Math.min(lo[0], m.P[i]); hi[0] = Math.max(hi[0], m.P[i]); lo[1] = Math.min(lo[1], m.P[i + 2]); hi[1] = Math.max(hi[1], m.P[i + 2]) }
  const c = [(lo[0] + hi[0]) / 2, Y, (lo[1] + hi[1]) / 2], r = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2; let n = 0
  log('medula em', c.map((x) => x.toFixed(2)).join(' '), 'raio', r.toFixed(2), medula?.nome)
  for (const it of comMalha) if (it.cat === 'encefalo' && /Spinal cord/.test(it.path.join('>')) && !/dura|^Spinal cord$|Cauda|Conus/i.test(it.en) && it.ms.some((k) => malhas[k].lo[1] < Y - 0.5 && malhas[k].hi[1] > Y + 0.5)) { it.vis = [4, 'm']; it.corte = { p: [1, Y, 0], c, r: r * 1.35, d: [0, 0.98, 0.18] }; n++ }
  const olho = malhas.find((m) => m.nome === 'Sclera' && m.lado !== 'l'); let o = 0
  for (const it of comMalha) if (it.gr === 3 && !/Suspensory|Iris|Cornea|Sclera/.test(it.en)) { it.vis = [6, 'e']; it.corte = { p: [0, olho.c[0], 1], c: olho.c, r: 1.75, d: [-0.93, 0.12, 0.34] }; o++ }
  log('em corte: medula', n, 'olho', o)
}
const inutil = []
for (const it of comPino) {
  let best = null
  for (const [j, { p }] of pinosT.entries()) if (it.pinos.includes(p)) dirs.forEach((dd, d) => {
    const c = Math.max(0, dd[0] * p.n[0] + dd[1] * p.n[1] + dd[2] * p.n[2]), sc = (v, k) => (v > 0.6 ? (0.35 + c) * peso[d] * v * k : 0)
    for (const [s, ctx] of [[sc(r1[d].pv[j], 1), 't'], [sc(soloV.get(p)[d], 0.62), 's']]) if (s > (best?.s ?? 0)) best = { s, d, ctx, p }
  })
  if (!best) { it.quiz = false; inutil.push(it.en); it.vis = [0, 's']; continue }
  it.vis = [best.d, best.ctx]; it.pinos = [best.p, ...it.pinos.filter((p) => p !== best.p)]
}
if (inutil.length) console.log('  pinos sem ângulo:', inutil.join('; '))
// Profundidade dos músculos: descasca o que já está à vista.
let resta = comMalha.filter((i) => i.sis === 'musculos' && !i.composto)
for (let c = 1; c <= 3; c++) {
  if (c === 3) { for (const it of resta) for (const k of it.ms) malhas[k].cam = 3; break }
  const r = await rodada([{ ms: resta.flatMap((i) => i.ms).concat(deSis('ossos')) }], resta.map((it) => ({ ms: foco(it), gs: [0] })))
  const sai = []
  resta.forEach((it, i) => { const mx = Math.max(...r.map((x) => x.out[i][0]), 1e-6); if (Math.max(...r.map((x) => x.out[i][1] / mx)) > (c === 1 ? 0.42 : 0.45)) sai.push(it) })
  for (const it of sai) for (const k of it.ms) malhas[k].cam = c
  resta = resta.filter((i) => !sai.includes(i)); log('músculos camada', c, sai.length, 'restam', resta.length)
}
for (const w of ws) w.terminate()

// ---------- 9. Níveis e quiz ----------
for (const it of itens) {
  const m = malhas[it.pinos ? it.pinos[0].m : it.ms[0]]
  const diag = it.pinos ? 0 : Math.max(...it.ms.map((k) => Math.hypot(...[0, 1, 2].map((a) => malhas[k].hi[a] - malhas[k].lo[a]))))
  if (!it.niv) it.niv = it.pinos || it.sis === 'fascias' || diag < 2.5 || /segment|Bifurcation|Nucleus pulposus|branch|digital|plexus|muscular|cutaneous/i.test(it.en) || ['encefalo', 'linfaticos'].includes(it.cat) ? 3 : it.cat === 'ossos' ? 2 : /arterias|veias|nervos|articulacoes/.test(it.cat) ? 3 : 2
  if (/^(Hairs|Eyelashes|Pubic hairs|Eyebrow$|Posterior segment of eyeball|Anterior segment of eyeball)/.test(it.en)) it.quiz = false
  const ld = it.en.match(/^(Left|Right) (.*)$/)
  if (ld && ['arterias', 'veias'].includes(it.cat) && !/coronary|brachiocephalic|pulmonary|colic|gastric|omental|hepatic|marginal|lung|lobar/i.test(it.en)) {
    it.ladoLivre = true
    const outro = porChave.get(it.cat + '|' + (ld[1] === 'Left' ? 'Right ' : 'Left ') + ld[2])
    if (outro && ld[1] === 'Left') it.quiz = false
  }
}
const deOsso = new Set(itens.filter((i) => i.cat === 'ossos').map((i) => assinatura(i.pt)))
for (const it of itens) if (it.cat === 'acidentes' && deOsso.has(assinatura(it.pt))) { it.quiz = false; console.log('  acidente igual a osso:', it.en, it.pt) }
// Peça de um conjunto (cabeça do bíceps, vértebra…): aponta para o conjunto.
for (const c of itens) if (c.composto) for (const id of c.pecas) { const p = porId.get(id); if (p && (p.cat === 'musculos' || !p.pai)) p.pai = c.id }
const nomesQ = new Map()
for (const it of itens) if (it.quiz) { const k = it.cat + '|' + assinatura(it.pt) + (it.pt.match(/^(Osso|Ligamento|Nervo|Músculo|Artéria|Veia)s /) ? 's' : ''); if (nomesQ.has(k)) { const a = nomesQ.get(k); const perde = it.composto || (!a.composto && NIVEL.has(it.id) && !NIVEL.has(a.id)) ? a : it; perde.quiz = false; console.log('  nome repetido:', it.pt, '|', a.en, '/', it.en); if (perde === a) nomesQ.set(k, it) } else nomesQ.set(k, it) }

// ---------- 10. Inserções musculares ----------
const semMusculo = new Set()
const INS = { 'Quadriceps femoris muscle': ['quadriceps', 'Rectus femoris muscle', 'Vastus medialis muscle', 'Vastus lateralis muscle', 'Vastus intermedius muscle'], 'Patellar ligament': ['quadriceps'], 'Triceps surae muscle': ['gastrocnemio', 'Soleus muscle', 'Plantaris muscle'], 'Iliopsoas muscle': ['iliopsoas', 'Psoas major', 'Iliacus muscle'], 'Biceps femoris muscle': ['biceps-femoral'], 'Erector spinae': ['eretor-espinha'], Masseter: ['masseter'], 'Lateral pterygoid muscle': ['pterigoideo-lateral'], 'Triceps brachii muscle': ['triceps-braquial'], 'Extensor carpi ulnaris': ['extensor-ulnar-carpo'], 'Adductor pollicis': ['adutor-polegar'], 'Flexor digitorum superficialis': ['flexor-superficial-dedos'], 'Pronator teres': ['pronador-redondo'], 'Pectoralis major muscle': ['peitoral-maior'], 'Deltoid muscle': ['deltoide'], 'Biceps brachii muscle': ['biceps-braquial'], 'Flexor carpi ulnaris': ['flexor-ulnar-carpo'],
  'Common flexor tendon': ['Flexor carpi radialis', 'Flexor carpi radialis muscle', 'Palmaris longus', 'Palmaris longus muscle', 'flexor-superficial-dedos', 'flexor-ulnar-carpo', 'pronador-redondo'], 'Common extensor tendon': ['Extensor carpi radialis brevis', 'Extensor digitorum', 'Extensor digitorum muscle', 'Extensor digiti minimi', 'Extensor digiti minimi muscle', 'extensor-ulnar-carpo'] }
for (const m of malhas) if (m.tipo !== 'parte') { const al = [porChave.get('musculos|' + m.nome), ...(INS[m.nome] ?? []).map((n) => porChave.get('musculos|' + n))].filter(Boolean); for (const it of al) { (it.ins ??= []).push(m.k); m.it ??= it } if (!al.length) semMusculo.add(m.nome) }
for (const it of itens) if (it.composto && it.cat === 'musculos') { const s = new Set([...(it.ins ?? []), ...it.pecas.flatMap((p) => porId.get(p).ins ?? [])]); if (s.size) it.ins = [...s] }
if (semMusculo.size) console.log('  inserções sem músculo:', [...semMusculo].join('; '))

// ---------- 11. Gravar ----------
await E.ready
rmSync(saida, { recursive: true, force: true }); mkdirSync(saida, { recursive: true })
const SIS = ['ossos', 'insercoes', 'musculos', 'fascias', 'arterias', 'veias', 'nervos', 'encefalo', 'orgaos', 'articulacoes', 'linfaticos', 'sentidos', 'superficie']
const ordem = []; const blocos = {}; let bytes = 0; const hash = createHash('sha1')
const camada = (m) => (m.sis === 'musculos' ? m.cam ?? 3 : 0)
for (const s of SIS) {
  const ms = malhas.filter((m) => m.sis === s && (m.tipo === 'parte' || m.it)); if (!ms.length) continue
  const V = ms.reduce((a, m) => a + m.P.length / 3, 0), Ni = ms.reduce((a, m) => a + m.I.length, 0)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const m of ms) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.lo[a]); hi[a] = Math.max(hi[a], m.hi[a]) }
  const esc = Math.max(...hi.map((h, a) => h - lo[a])) / 65535
  const pv = new Uint16Array(V * 4), nn = new Int8Array(V * 4), ix = new Uint32Array(Ni)
  let v = 0, i = 0
  for (const m of ms) {
    m.n = ordem.length; ordem.push(m)
    const loc = Uint32Array.from(m.I), [remap, u] = E.reorderMesh(loc, true, true)
    m.bi = i; m.bn = loc.length
    for (let q = 0; q < remap.length; q++) { const d = remap[q]; if (d === 0xffffffff) continue; const o = v + d; for (let a = 0; a < 3; a++) { pv[o * 4 + a] = Math.round((m.P[q * 3 + a] - lo[a]) / esc); nn[o * 4 + a] = Math.round(m.N[q * 3 + a] * 127) } pv[o * 4 + 3] = m.n; nn[o * 4 + 3] = m.tipo === 'origem' ? 1 : m.tipo === 'insercao' ? 2 : m.T[q] }
    for (let q = 0; q < loc.length; q++) ix[i + q] = loc[q] + v
    v += u; i += loc.length
  }
  const u8 = (a, n) => new Uint8Array(a.buffer, 0, n)
  const a = E.encodeVertexBuffer(u8(pv, v * 8), v, 8), b = E.encodeVertexBuffer(u8(nn, v * 4), v, 4), c = E.encodeIndexBuffer(u8(ix, Ni * 4), Ni, 4)
  writeFileSync(join(saida, s + '.bin'), Buffer.concat([a, b, c])); hash.update(a).update(b).update(c); bytes += a.length + b.length + c.length
  blocos[s] = { nv: v, ni: Ni, t: [a.length, b.length, c.length], lo: lo.map((x) => +x.toFixed(4)), esc, m0: ms[0].n, mn: ms.length }
  log(s, ms.length, 'peças', (Ni / 3) | 0, 'tri', ((a.length + b.length + c.length) / 1e6).toFixed(2), 'MB')
}
const f2 = (x) => Math.round(x * 100) / 100
const idx2 = new Map(itens.map((it, i) => [it.id, i]))
const saiItens = itens.map((it) => {
  const ms = it.pinos ? [] : it.ms, fo = it.pinos ? [] : foco(it)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const k of fo) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], malhas[k].lo[a]); hi[a] = Math.max(hi[a], malhas[k].hi[a]) }
  const o = { id: it.id, pt: it.pt, la: it.la || undefined, cat: it.cat, sis: it.sis, niv: it.niv, reg: it.reg.map((r) => R[r]), syn: it.syn.length ? it.syn : undefined, dica: it.dica || undefined, nota: it.nota || undefined, oina: it.oina, pai: idx2.get(it.pai), viz: it.viz?.length ? it.viz.map((v) => idx2.get(v)) : undefined, vis: it.vis, q: it.quiz ? 1 : 0, ll: it.ladoLivre ? 1 : undefined, comp: it.composto ? 1 : undefined, auto: it.auto ? 1 : undefined }
  if (it.gr >= 0) o.gr = it.gr
  if (it.corte) o.corte = { ...it.corte, p: it.corte.p.map(f2), c: it.corte.c.map(f2), r: f2(it.corte.r) }
  if (it.pinos) { o.pin = it.pinos.map((p) => [...p.p.map(f2), ...p.n.map(f2), malhas[p.m].n]) } else { o.m = ms.map((k) => malhas[k].n); o.c = lo.map((x, a) => f2((x + hi[a]) / 2)); o.r = f2(Math.hypot(...lo.map((x, a) => hi[a] - x)) / 2) }
  if (it.ins) o.ins = it.ins.map((k) => malhas[k].n)
  return o
})
writeFileSync(join(saida, 'atlas.json'), JSON.stringify({ v: hash.digest('hex').slice(0, 8), regioes: REG, dirs: dirs.map((d) => d.map((x) => +x.toFixed(4))), blocos, malhas: ordem.map((m) => [m.bi, m.bn, m.it ? idx2.get(m.it.id) : -1, m.lado === 'l' ? 1 : m.lado === 'r' ? 2 : 0, camada(m), ...m.c.map(f2)]), itens: saiItens }))
log('total', (bytes / 1e6).toFixed(2), 'MB; itens', itens.length, 'no quiz', itens.filter((i) => i.quiz).length)
for (const c of [...new Set(itens.map((i) => i.cat))]) { const q = itens.filter((i) => i.cat === c && i.quiz); console.log(' ', c, q.length, 'níveis', [1, 2, 3].map((n) => q.filter((i) => i.niv === n).length).join('/'), 'contexto', ['t', 'o', 'f', 's', 'g', 'm', 'e'].map((x) => x + q.filter((i) => i.vis[1] === x).length).join(' ')) }
