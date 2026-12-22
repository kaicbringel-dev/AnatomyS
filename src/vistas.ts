// Decide o que aparece em volta de cada estrutura: contexto opaco, fantasma ou escondido, e de onde a câmera olha.
import { REGIOES, type Atlas, type Cat, type Item, type Malha, type Sis } from './atlas.ts'
import type { Cena, Marca, Mira, Modo } from './cena.ts'

// Peças que tapam tudo: só aparecem quando são o alvo.
const VEUS = /^(pleura|greater-omentum|mucosa-of-nasal-cavity|hairs-of-head|pubic-hairs|eyelashes|spinal-dura|falx-cerebri|tentorium-cerebelli|choroid-plexus|mesocolon|cauda-equina|white-matter-of-telencephalon)/
export const veu = (a: Atlas, m: Malha) => m.item >= 0 && VEUS.test(a.itens[m.item].id)
export const SISDE: Record<Cat, Sis> = { ossos: 'ossos', acidentes: 'ossos', musculos: 'musculos', articulacoes: 'articulacoes', arterias: 'arterias', veias: 'veias', nervos: 'nervos', encefalo: 'encefalo', orgaos: 'orgaos', linfaticos: 'linfaticos', sentidos: 'sentidos', superficie: 'superficie' }

export const malhasDe = (a: Atlas, it: Item): number[] => it.m ?? [...new Set((it.pin ?? []).map((p) => p[6]))]
const OUVIDO = /^(malleus|incus|stapes)$/ // os três ossículos aparecem juntos
const INTERNO = /leaflet|papillary/
const VASOS = ['arterias', 'veias', 'nervos']
const MINIMO: Partial<Record<Sis, number>> = { linfaticos: 8, nervos: 6, arterias: 5.5, veias: 5.5, fascias: 5, musculos: 3, articulacoes: 2.6 }
const raioVisto = (it: Item) => Math.max(MINIMO[it.sis] ?? 0, it.r! * 1.75 + 3.6 * (1 - Math.exp(-it.r! / 2)))

export function contexto(a: Atlas, it: Item): { sis: Sis[]; modo: (m: Malha) => Modo } {
  const alvo = new Set(malhasDe(a, it)), [, c] = it.vis, s = it.sis
  const M = (sis: Sis[], f: (m: Malha) => Modo) => ({ sis: [...new Set<Sis>([...sis, s])], modo: (m: Malha): Modo => (alvo.has(m.n) ? (c === 'e' && m.lado === 1 ? 0 : 1) : veu(a, m) ? 0 : f(m)) })
  const medula = it.cat === 'encefalo' && it.reg.includes(5)
  switch (it.cat) {
    case 'ossos': return M(['ossos'], (m) => (c === 'f' && !(OUVIDO.test(it.id) && m.item >= 0 && OUVIDO.test(a.itens[m.item].id)) ? 2 : 1))
    case 'acidentes': return M(['ossos'], () => (c === 's' ? 2 : 1))
    case 'musculos': return M(c === 't' ? ['ossos', 'musculos'] : ['ossos'], (m) => (m.sis === 'fascias' ? 0 : m.sis === 'ossos' ? (c === 'f' ? 2 : 1) : c === 't' ? 1 : 0))
    case 'articulacoes': return M(['ossos'], (m) => (m.sis === 'ossos' ? (c === 'f' ? 2 : 1) : c === 't' ? 1 : 0))
    case 'encefalo': if (c === 'm') return M(['encefalo'], (m) => (m.item >= 0 && a.itens[m.item].corte ? 1 : 0)); return M(medula ? ['ossos', 'encefalo'] : ['encefalo'], (m) => (m.sis === 'ossos' ? 2 : medula ? 1 : c === 't' ? 1 : 2))
    case 'orgaos': if (it.gr !== undefined && 'gf'.includes(c)) return M(['orgaos'], (m) => (m.item >= 0 && a.itens[m.item].gr === it.gr && !(c === 'g' && INTERNO.test(a.itens[m.item].id)) ? (c === 'g' ? 1 : 2) : 0)); return M(c === 't' ? ['ossos', 'orgaos'] : ['orgaos'], (m) => (m.sis === 'ossos' ? 2 : c === 't' ? 1 : c === 's' ? 0 : 2))
    case 'sentidos': if (it.gr !== undefined && 'gfe'.includes(c)) return M(c === 'e' ? ['sentidos'] : ['ossos', 'sentidos'], (m) => (m.sis === 'ossos' ? 2 : c === 'e' && m.lado === 1 ? 0 : m.item >= 0 && a.itens[m.item].gr === it.gr && !/segment-of-eyeball/.test(a.itens[m.item].id) ? (c === 'f' ? 2 : 1) : 0)); return M(['ossos'], (m) => (m.sis === 'ossos' ? 2 : c === 't' ? 1 : c === 's' ? 0 : 2))
    case 'superficie': return M(['superficie'], () => 1)
    default: return M(['ossos'], (m) => (m.sis === 'ossos' ? 2 : 1))
  }
}

export function mira(a: Atlas, it: Item, comCorte = false): Mira {
  if (comCorte && it.corte) return { c: it.corte.c, r: it.corte.r, dir: it.corte.d, margem: 1.15 }
  const dir = a.dirs[it.vis[0]]
  if (it.pin) {
    const p = it.pin[0], pai = a.itens[a.malhas[p[6]].item], rp = pai?.r ?? 8
    // Aproxima do ponto sem perder de vista o osso inteiro (ou um bom pedaço dele).
    const r = Math.min(rp * 1.15, 13), k = rp > 13 ? 0.8 : 0.3, c = a.malhas[p[6]].c
    return { c: [0, 1, 2].map((i) => p[i] * k + c[i] * (1 - k)) as Mira['c'], r: Math.max(1.2, r), dir }
  }
  return { c: it.c!, r: raioVisto(it), dir, margem: 1 }
}

/** Prepara o palco para perguntar uma estrutura. */
export async function encena(cena: Cena, it: Item, o: { marca?: Marca; outro?: Item; anima?: boolean; pulsa?: boolean } = {}): Promise<boolean> {
  const a = cena.atlas, c = contexto(a, it), alvo = malhasDe(a, it)
  const outras = o.outro ? malhasDe(a, o.outro) : [], sis = o.outro && !o.outro.pin ? [...new Set([...c.sis, o.outro.sis])] : c.sis, so = new Set(outras)
  if (!(await cena.mostra(sis, (m) => (so.has(m.n) ? 1 : c.sis.includes(m.sis) ? c.modo(m) : 0)))) return false
  const mk = new Map<number, Marca>(); if (!it.pin) for (const k of alvo) mk.set(k, o.marca ?? 'alvo'); if (o.outro && !o.outro.pin) for (const k of outras) if (!mk.has(k)) mk.set(k, 'outro')
  // Vasos e nervos são finos: apaga um pouco os outros para o alvo saltar.
  if (VASOS.includes(it.sis)) for (const m of a.malhas) if (m.sis === it.sis && !mk.has(m.n)) mk.set(m.n, 'apagada')
  cena.alfinete(it.pin ? it.pin[0] : null); cena.marca(mk, o.pulsa ?? true)
  cena.corte(it.corte ? { eixo: it.corte.p[0], pos: it.corte.p[1], inv: !!it.corte.p[2], capa: it.vis[1] === 'm' } : null)
  if (o.anima !== false) cena.olha({ ...mira(a, it, true), de: it.corte ? 1.8 : 2.6 }, 1100)
  return true
}

/** Origem (vermelho) e inserção (azul) desenhadas nos ossos. */
export async function encenaInsercoes(cena: Cena, it: Item) {
  const a = cena.atlas, ins = new Set(it.ins)
  if (!(await cena.mostra(['ossos', 'insercoes', 'musculos'], (m) => (m.sis === 'ossos' ? 1 : m.sis === 'insercoes' ? (ins.has(m.n) ? 1 : 0) : it.m!.includes(m.n) ? 2 : 0)))) return
  cena.alfinete(null); cena.marca(new Map()); const pts = it.ins!.map((k) => a.malhas[k]).filter((m) => m.lado !== 1).map((m) => m.c)
  if (!pts.length) return
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])))
  cena.olha({ c: lo.map((x, i) => (x + hi[i]) / 2) as Mira['c'], r: Math.max(8, Math.hypot(...lo.map((x, i) => hi[i] - x)) / 2 + 5), dir: a.dirs[it.vis[0]] }, 700)
}

const naRegiao = (a: Atlas, m: Malha, regs: number[]) => !regs.length || (m.item >= 0 && a.itens[m.item].reg.some((r) => regs.includes(r)))
export function miraRegioes(regs: number[], costas = false): Mira {
  if (!regs.length) return { c: [0, 88, 0], r: 92, dir: [0, 0, costas ? -1 : 1], margem: 1.02 }
  const y0 = Math.min(...regs.map((r) => REGIOES[r].c[1] - REGIOES[r].r)), y1 = Math.max(...regs.map((r) => REGIOES[r].c[1] + REGIOES[r].r))
  const dir: Mira['dir'] = costas || (regs.length === 1 && regs[0] === 5) ? [0, 0, -1] : [0, 0, 1]
  return { c: [0, (y0 + y1) / 2, 0], r: Math.max((y1 - y0) / 2, ...regs.map((r) => (r >= 6 && r <= 8 ? 34 : 0))), dir }
}
/** Tela inicial: as categorias escolhidas dentro do contorno do corpo, só nas regiões escolhidas. */
export async function encenaEscolha(cena: Cena, cats: Cat[], regs: number[], anima = true) {
  const a = cena.atlas, sis = [...new Set(cats.map((c) => SISDE[c]))], pele = sis.includes('superficie')
  if (!(await cena.mostra([...sis, 'superficie'], (m) => (m.sis === 'superficie' ? (veu(a, m) ? 0 : pele && naRegiao(a, m, regs) ? 1 : 2) : veu(a, m) ? 0 : naRegiao(a, m, regs) ? 1 : 0)))) return
  cena.corte(null); cena.alfinete(null); cena.marca(new Map())
  if (anima) cena.olha(miraRegioes(regs), 800)
}

/** Modo "Encontrar": tudo da categoria à vista, sem marcar nada. */
export async function encenaBusca(cena: Cena, it: Item) {
  const a = cena.atlas, camada = it.cat === 'musculos' ? Math.min(...it.m!.map((k) => a.malhas[k].cam || 3)) : 0
  const fantasma = ['arterias', 'veias', 'nervos', 'linfaticos', 'orgaos', 'sentidos'].includes(it.cat), c = contexto(a, it)
  if (!(await cena.mostra([...new Set<Sis>(['ossos', it.sis])].filter((s) => it.cat !== 'superficie' && it.cat !== 'encefalo' ? true : s === it.sis), (m) => (it.m!.includes(m.n) ? 1 : veu(a, m) ? 0 : m.sis === 'musculos' ? (m.cam >= camada ? 1 : 0) : m.sis === 'ossos' && fantasma ? 2 : c.sis.includes(m.sis) ? 1 : 0)))) return
  cena.corte(null); cena.alfinete(null); cena.marca(new Map())
  const m = mira(a, it); cena.olha({ c: [m.c[0] * 0.55, m.c[1] + (((it.i * 7) % 5) - 2) * m.r * 0.12, m.c[2] * 0.5], r: Math.max(m.r * 2.1, 14), dir: m.dir }, 900)
}
/** Serve para o modo "Encontrar"? Precisa ser uma peça que dê para ver e tocar. */
export const daParaTocar = (it: Item) => !it.pin && !'fme'.includes(it.vis[1]) && it.sis !== 'fascias' && (it.r ?? 0) > 0.4
