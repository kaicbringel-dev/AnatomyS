// Carrega o atlas (nomes, regiões, dicas) e as malhas 3D comprimidas de cada sistema.
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { fichas, assinatura } from './texto.ts'

export type Sis = 'ossos' | 'insercoes' | 'musculos' | 'fascias' | 'arterias' | 'veias' | 'nervos' | 'encefalo' | 'orgaos' | 'articulacoes' | 'linfaticos' | 'sentidos' | 'superficie'
export type Cat = 'ossos' | 'acidentes' | 'musculos' | 'articulacoes' | 'arterias' | 'veias' | 'nervos' | 'encefalo' | 'orgaos' | 'linfaticos' | 'sentidos' | 'superficie'

export interface Item {
  i: number; id: string; pt: string; la?: string; cat: Cat; sis: Sis; niv: 1 | 2 | 3; reg: number[]; syn?: string[]; dica?: string; nota?: string
  oina?: [string, string, string, string]; pai?: number; viz?: number[]; vis: [number, 't' | 'o' | 'f' | 's' | 'g' | 'm' | 'e']; gr?: number; corte?: { p: [0 | 1 | 2, number, 0 | 1]; c: [number, number, number]; r: number; d: [number, number, number] }; q: 0 | 1; ll?: 1; comp?: 1; auto?: 1
  m?: number[]; c?: [number, number, number]; r?: number; ins?: number[]; pin?: number[][]
}
export interface Malha { n: number; i0: number; in: number; item: number; lado: 0 | 1 | 2; cam: number; c: [number, number, number]; sis: Sis }
export interface Bloco { nv: number; ni: number; t: [number, number, number]; lo: [number, number, number]; esc: number; m0: number; mn: number }
export interface Dados { pos: Uint16Array; nor: Int8Array; idx: Uint32Array }

export const CATS: { id: Cat; nome: string; um: string; varios: string; fem?: boolean }[] = [
  { id: 'ossos', nome: 'Ossos', um: 'osso', varios: 'ossos' },
  { id: 'acidentes', nome: 'Acidentes ósseos', um: 'acidente ósseo', varios: 'acidentes ósseos' },
  { id: 'articulacoes', nome: 'Articulações', um: 'estrutura articular', varios: 'estruturas articulares', fem: true },
  { id: 'musculos', nome: 'Músculos', um: 'músculo', varios: 'músculos' },
  { id: 'arterias', nome: 'Artérias', um: 'artéria', varios: 'artérias', fem: true },
  { id: 'veias', nome: 'Veias', um: 'veia', varios: 'veias', fem: true },
  { id: 'nervos', nome: 'Nervos', um: 'nervo', varios: 'nervos' },
  { id: 'encefalo', nome: 'Encéfalo e medula', um: 'estrutura nervosa', varios: 'estruturas do sistema nervoso central', fem: true },
  { id: 'orgaos', nome: 'Órgãos', um: 'estrutura', varios: 'órgãos e partes', fem: true },
  { id: 'linfaticos', nome: 'Linfáticos', um: 'estrutura linfática', varios: 'estruturas linfáticas', fem: true },
  { id: 'sentidos', nome: 'Olho e orelha', um: 'estrutura', varios: 'estruturas do olho e da orelha', fem: true },
  { id: 'superficie', nome: 'Superfície', um: 'região da superfície', varios: 'regiões da superfície', fem: true },
]
export const cat = (id: Cat) => CATS.find((c) => c.id === id)!
export const REGIOES = [
  { nome: 'Cabeça', de: 'da cabeça', c: [0, 163, 0], r: 14 }, { nome: 'Pescoço', de: 'do pescoço', c: [0, 146, 0], r: 11 },
  { nome: 'Tórax', de: 'do tórax', c: [0, 126, 0], r: 24 }, { nome: 'Abdome', de: 'do abdome', c: [0, 106, 0], r: 21 },
  { nome: 'Pelve', de: 'da pelve', c: [0, 92, 0], r: 18 }, { nome: 'Dorso e coluna', de: 'do dorso e da coluna', c: [0, 120, 0], r: 40 },
  { nome: 'Ombro e braço', de: 'do ombro e do braço', c: [0, 128, 0], r: 30 }, { nome: 'Antebraço', de: 'do antebraço', c: [0, 100, 0], r: 32 },
  { nome: 'Mão', de: 'da mão', c: [0, 82, 0], r: 32 }, { nome: 'Quadril e coxa', de: 'do quadril e da coxa', c: [0, 72, 0], r: 32 },
  { nome: 'Perna', de: 'da perna', c: [0, 32, 0], r: 28 }, { nome: 'Pé', de: 'do pé', c: [0, 6, 4], r: 18 },
] as const

interface Bruto { regioes: string[]; dirs: [number, number, number][]; v: string; blocos: Record<Sis, Bloco>; malhas: [number, number, number, 0 | 1 | 2, number, number, number, number][]; itens: Omit<Item, 'i'>[] }

export class Atlas {
  itens: Item[]; malhas: Malha[]; dirs: [number, number, number][]; blocos: Record<Sis, Bloco>; porId = new Map<string, Item>(); vocab = new Set<string>()
  private nomes = new Map<string, Item[]>(); private cache = new Map<Sis, Promise<Dados>>(); private base: string; private v: string
  constructor(b: Bruto, base: string) {
    this.base = base; this.v = b.v
    this.itens = b.itens.map((x, i) => ({ ...x, i })); this.dirs = b.dirs; this.blocos = b.blocos
    const de: Sis[] = []; for (const [s, x] of Object.entries(b.blocos)) for (let k = 0; k < x.mn; k++) de[x.m0 + k] = s as Sis
    this.malhas = b.malhas.map(([i0, n, item, lado, cam, x, y, z], k) => ({ n: k, i0, in: n, item, lado, cam, c: [x, y, z], sis: de[k] }))
    for (const it of this.itens) {
      this.porId.set(it.id, it)
      if (!it.q) continue
      for (const n of [it.pt, ...(it.syn ?? [])]) { fichas(n).forEach((w) => this.vocab.add(w)); const k = assinatura(n), a = this.nomes.get(k); if (a) { if (!a.includes(it)) a.push(it) } else this.nomes.set(k, [it]) }
    }
  }
  /** Estrutura cujo nome é exatamente o que foi digitado, com preferência pela mesma categoria. */
  achaNome(s: string, c: Cat): Item | undefined { const a = this.nomes.get(assinatura(s)); return a?.find((x) => x.cat === c) ?? a?.[0] }
  pai(it: Item) { return it.pai === undefined ? undefined : this.itens[it.pai] }
  bloco(s: Sis): Promise<Dados> {
    let p = this.cache.get(s)
    if (!p) { p = this.baixa(s).catch((e) => { this.cache.delete(s); throw e }); this.cache.set(s, p) }
    return p
  }
  private async baixa(s: Sis): Promise<Dados> {
    const b = this.blocos[s], r = await fetch(`${this.base}atlas/${s}.bin?v=${this.v}`)
    if (!r.ok) throw new Error('Não consegui baixar ' + s)
    const buf = new Uint8Array(await r.arrayBuffer()); await MeshoptDecoder.ready
    const [ta, tb, tc] = b.t, pos = new Uint8Array(b.nv * 8), nor = new Uint8Array(b.nv * 4), idx = new Uint8Array(b.ni * 4)
    MeshoptDecoder.decodeVertexBuffer(pos, b.nv, 8, buf.subarray(0, ta))
    MeshoptDecoder.decodeVertexBuffer(nor, b.nv, 4, buf.subarray(ta, ta + tb))
    MeshoptDecoder.decodeIndexBuffer(idx, b.ni, 4, buf.subarray(ta + tb, ta + tb + tc))
    return { pos: new Uint16Array(pos.buffer), nor: new Int8Array(nor.buffer), idx: new Uint32Array(idx.buffer) }
  }
  /** Guarda tudo no aparelho para funcionar sem internet. */
  async baixaTudo() { for (const s of Object.keys(this.blocos) as Sis[]) await fetch(`${this.base}atlas/${s}.bin?v=${this.v}`).then((r) => r.arrayBuffer()).catch(() => 0) }
}
export async function carregaAtlas(): Promise<Atlas> {
  const base = import.meta.env.BASE_URL, r = await fetch(`${base}atlas/atlas.json`)
  if (!r.ok) throw new Error('Não consegui baixar o atlas.')
  return new Atlas(await r.json(), base)
}
