// Repetição espaçada (algoritmo FSRS). Intervalos em dias; quem erra revê na mesma sessão e no dia seguinte.
import { fsrs, createEmptyCard, type Card, type Grade } from 'ts-fsrs'

export type Nota = 1 | 2 | 3 | 4 // errei, difícil, bom, fácil
export interface Cartao { v: number; e: number; d: number; i: number; r: number; l: number; s: number; u: number; p?: 1 }
// v vencimento, e estabilidade, d dificuldade, i intervalo, r revisões, l lapsos, s estado, u última revisão, p precisa repetir hoje

const agenda = fsrs({ request_retention: 0.92, maximum_interval: 120, enable_fuzz: false, enable_short_term: false })
const DIA = 864e5

const abre = (c: Cartao | undefined, agora: number): Card => c
  ? { ...createEmptyCard(new Date(agora)), due: new Date(c.v), stability: c.e, difficulty: c.d, scheduled_days: c.i, reps: c.r, lapses: c.l, state: c.s as Card['state'], last_review: new Date(c.u) }
  : createEmptyCard(new Date(agora))

/** Meia-noite local: um cartão "de amanhã" fica disponível desde cedo. */
const inicioDoDia = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }

export function avalia(c: Cartao | undefined, nota: Nota, agora = Date.now()): Cartao {
  // Reacertou no mesmo dia depois de errar: mantém o intervalo do erro e só encerra a repetição.
  if (c?.p && nota > 1 && inicioDoDia(agora) === inicioDoDia(c.u)) { const { p: _, ...x } = c; return { ...x, v: inicioDoDia(c.u) + Math.max(1, c.i) * DIA } }
  const n = agenda.next(abre(c, agora), new Date(agora), nota as Grade).card
  const dias = Math.max(1, Math.round(n.scheduled_days))
  const base: Cartao = { v: inicioDoDia(agora) + dias * DIA, e: +n.stability.toFixed(4), d: +n.difficulty.toFixed(4), i: dias, r: n.reps, l: n.lapses, s: n.state, u: agora }
  return nota === 1 ? { ...base, i: 1, v: agora, p: 1 } : base
}

export function previsao(c: Cartao | undefined, agora = Date.now()): Record<Nota, string> {
  const f = (n: Nota) => { const x = avalia(c, n, agora); return n === 1 ? 'hoje' : intervalo(Math.round((inicioDoDia(x.v) - inicioDoDia(agora)) / DIA)) }
  return { 1: f(1), 2: f(2), 3: f(3), 4: f(4) }
}
export const intervalo = (d: number) => (d <= 0 ? 'hoje' : d === 1 ? 'amanhã' : d < 30 ? `${d} dias` : d < 45 ? '1 mês' : `${Math.round(d / 30)} meses`)
export const vencido = (c: Cartao, agora = Date.now()) => c.v <= agora
/** Aprendido: o intervalo já passou de duas semanas. */
export const firme = (c: Cartao) => !c.p && c.i >= 14
