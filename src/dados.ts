// Progresso, preferências e anotações guardados neste aparelho.
import { useSyncExternalStore } from 'react'
import type { Atlas, Cat, Item } from './atlas.ts'
import { avalia, vencido, type Cartao, type Nota } from './srs.ts'
import { daParaTocar } from './vistas.ts'

export type ModoEstudo = 'digitar' | 'encontrar' | 'prova'
export interface Escolha { cats: Cat[]; regs: number[]; niv: 1 | 2 | 3; modo: ModoEstudo; tam: number }
export interface Guardado { v: 1; cartoes: Record<string, Cartao>; notas: Record<string, string>; dias: Record<string, [number, number]>; tema: 'auto' | 'claro' | 'escuro'; escolha: Escolha }
// O app se chamava Camadas na beta 1. A chave ficou para ninguém perder o progresso.
const CHAVE = 'camadas:v1'
const VAZIO = (): Guardado => ({ v: 1, cartoes: {}, notas: {}, dias: {}, tema: 'auto', escolha: { cats: ['ossos'], regs: [], niv: 1, modo: 'digitar', tam: 10 } })

const eObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** Aceita só o que tem o formato esperado, para um backup estragado não quebrar o app. */
export function valida(x: unknown): Guardado | null {
  if (!eObj(x) || x.v !== 1 || !eObj(x.cartoes)) return null
  const g = VAZIO(), num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  for (const [k, c] of Object.entries(x.cartoes)) if (eObj(c) && ['v', 'e', 'd', 'i', 'r', 'l', 's', 'u'].every((f) => num(c[f])) && /^[de]:/.test(k)) g.cartoes[k] = c as unknown as Cartao
  if (eObj(x.notas)) for (const [k, n] of Object.entries(x.notas)) if (typeof n === 'string') g.notas[k] = n
  if (eObj(x.dias)) for (const [k, d] of Object.entries(x.dias)) if (Array.isArray(d) && num(d[0]) && num(d[1])) g.dias[k] = [d[0], d[1]]
  if (x.tema === 'claro' || x.tema === 'escuro') g.tema = x.tema
  if (eObj(x.escolha) && Array.isArray(x.escolha.cats) && x.escolha.cats.length && Array.isArray(x.escolha.regs)) g.escolha = { ...g.escolha, ...(x.escolha as unknown as Escolha) }
  return g
}
let g: Guardado = VAZIO(), falhou = false
try { g = valida(JSON.parse(localStorage.getItem(CHAVE) ?? 'null')) ?? g } catch { /* começa do zero */ }
const ouve = new Set<() => void>()
function grava(n: Guardado) { g = n; try { localStorage.setItem(CHAVE, JSON.stringify(g)); falhou = false } catch { falhou = true } ouve.forEach((f) => f()) }
addEventListener('storage', (e) => { if (e.key === CHAVE && e.newValue) { try { g = valida(JSON.parse(e.newValue)) ?? g; ouve.forEach((f) => f()) } catch { /* ignora */ } } })

export const useDados = () => useSyncExternalStore((f) => (ouve.add(f), () => ouve.delete(f)), () => g)
export const dados = () => g
export const semEspaco = () => falhou
export const muda = (p: Partial<Guardado>) => grava({ ...g, ...p })
export const mudaEscolha = (p: Partial<Escolha>) => muda({ escolha: { ...g.escolha, ...p } })
export const anota = (id: string, t: string) => { const n = { ...g.notas }; if (t.trim()) n[id] = t; else delete n[id]; muda({ notas: n }) }
export const dia = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export type Tipo = 'd' | 'e' // digitar, encontrar
export const chave = (t: Tipo, id: string) => t + ':' + id
export function registra(t: Tipo, it: Item, nota: Nota) {
  const k = chave(t, it.id), h = dia(), [f, c] = g.dias[h] ?? [0, 0]
  grava({ ...g, cartoes: { ...g.cartoes, [k]: avalia(g.cartoes[k], nota) }, dias: { ...g.dias, [h]: [f + 1, c + (nota > 1 ? 1 : 0)] } })
}
export function sequencia(dias = g.dias): number {
  let n = 0; const d = new Date(); if (!dias[dia(d.getTime())]) d.setDate(d.getDate() - 1)
  while (dias[dia(d.getTime())]) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export interface Pergunta { it: Item; t: Tipo }
export const conjunto = (a: Atlas, e: Escolha): Item[] => a.itens.filter((i) => i.q && i.niv <= e.niv && e.cats.includes(i.cat) && (!e.regs.length || i.reg.some((r) => e.regs.includes(r))) && (e.modo !== 'encontrar' || daParaTocar(i)))
const embaralha = <X,>(l: X[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export function situacao(itens: Item[], t: Tipo) {
  const c = g.cartoes; let rev = 0, novos = 0
  for (const i of itens) { const x = c[chave(t, i.id)]; if (!x) novos++; else if (vencido(x)) rev++ }
  return { rev, novos, total: itens.length }
}
/** Primeiro o que venceu, depois o que é novo (do básico ao avançado), depois o que vence antes. */
export function montaSessao(a: Atlas, e: Escolha): Pergunta[] {
  const t: Tipo = e.modo === 'encontrar' ? 'e' : 'd', l = conjunto(a, e), c = g.cartoes
  if (e.modo === 'prova') return embaralha(l).slice(0, e.tam).map((it) => ({ it, t }))
  const v = embaralha(l.filter((i) => c[chave(t, i.id)] && vencido(c[chave(t, i.id)]))), n = embaralha(l.filter((i) => !c[chave(t, i.id)])).sort((x, y) => x.niv - y.niv)
  const f = l.filter((i) => c[chave(t, i.id)] && !vencido(c[chave(t, i.id)])).sort((x, y) => c[chave(t, x.id)].v - c[chave(t, y.id)].v)
  const novos = n.slice(0, Math.max(0, e.tam - v.length)), base = [...v, ...novos]
  return embaralha((base.length ? base : f).slice(0, e.tam)).map((it) => ({ it, t }))
}
export function vencidos(a: Atlas): Pergunta[] {
  return Object.entries(g.cartoes).filter(([, c]) => vencido(c)).sort((x, y) => x[1].v - y[1].v).flatMap(([k]) => { const it = a.porId.get(k.slice(2)); return it ? [{ it, t: k[0] as Tipo }] : [] })
}
