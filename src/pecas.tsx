// Pequenas peças de interface usadas em várias telas.
import { useState, type ReactNode } from 'react'
import { cat, type Atlas, type Cat, type Item } from './atlas.ts'
import { anota, useDados } from './dados.ts'

const D = {
  estudar: 'M4 6.5C6.5 5 9.5 5 12 6.5c2.5-1.5 5.5-1.5 8 0V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0zM12 6.5V19',
  revisar: 'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4',
  explorar: 'M12 3l8 4-8 4-8-4zM4 12l8 4 8-4M4 16.5l8 4 8-4',
  progresso: 'M5 19v-6M12 19V5M19 19v-9',
  tema: 'M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16',
  fechar: 'M6 6l12 12M18 6L6 18', centro: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M12 10v4M10 12h4', busca: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20',
  corte: 'M4 12h16M12 4v3M12 17v3M7 7l-2-2M17 17l2 2', camadas: 'M12 3l8 4-8 4-8-4zM4 12l8 4 8-4', olho: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', virar: 'M4 12c0-3 3.5-5 8-5s8 2 8 5-3.5 5-8 5M12 17l3-3M12 17l3 3', certo: 'M5 12.5l4.5 4.5L19 7.5', mais: 'M12 5v14M5 12h14',
}
export const Icone = ({ n }: { n: keyof typeof D }) => <svg className="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={D[n]} /></svg>

export const COR: Record<Cat, string> = { ossos: '#d9c79f', acidentes: '#6a35e8', articulacoes: '#9fc0c4', musculos: '#b25a4d', arterias: '#c23b33', veias: '#3f6da6', nervos: '#dfb63f', encefalo: '#d9a997', orgaos: '#cf8a6b', linfaticos: '#6fa578', sentidos: '#8fb3c9', superficie: '#c4937a' }
export const Latim = ({ it }: { it: Item }) => (it.la && it.la.toLowerCase() !== it.pt.toLowerCase() ? <p className="latim" lang="la">{it.la}</p> : null)
export const minus = (s: string) => (/^[A-ZÀ-Ý]{2}|^[A-Z](\s|\d|\.|$)/.test(s) ? s : s[0].toLowerCase() + s.slice(1))

const SING = /^(b[íi]ceps|tr[íi]ceps|quadr[íi]ceps|atlas|p[úu]bis|p[êe]nis|[áa]xis|v[ôo]mer|[ií]ris|t[áa]lus|c[íi]lios)\b/i
export function pergunta(it: Item): string {
  const p = it.pt.split(' ')[0], plural = /s$/.test(p) && !SING.test(p), c = cat(it.cat)
  if (it.cat === 'ossos' && /dente|molar|canin|incisiv/i.test(it.pt)) return /^dentes/i.test(it.pt) ? 'Que dentes são estes?' : 'Que dente é este?'
  if (it.cat === 'ossos' && /cartilage/i.test(it.pt)) return plural ? 'Que cartilagens são estas?' : 'Que cartilagem é esta?'
  if (it.pin) return it.cat === 'acidentes' ? 'O que o alfinete aponta neste osso?' : 'O que o alfinete aponta?'
  if (['orgaos', 'sentidos'].includes(it.cat)) return plural ? 'Que estruturas são estas?' : 'Que estrutura é esta?'
  if (it.sis === 'fascias') return plural ? 'Que estruturas são estas?' : 'Que estrutura é esta?'
  if (plural) return `Que ${it.cat === 'encefalo' ? 'estruturas nervosas' : c.varios} são ${c.fem ? 'estas' : 'estes'}?`
  return `Que ${c.um} é ${c.fem ? 'esta' : 'este'}?`
}

/** Ficha de estudo: o que vale a pena lembrar sobre a estrutura. */
export function Ficha({ atlas, it, children }: { atlas: Atlas; it: Item; children?: ReactNode }) {
  const d = useDados(), nota = d.notas[it.id] ?? '', [abre, setAbre] = useState(false), pai = atlas.pai(it)
  return (
    <div className="ficha">
      {it.oina && <dl>{(['Origem', 'Inserção', 'Inervação', 'Ação'] as const).map((k, i) => it.oina![i] && <div key={k}><dt>{k}</dt><dd>{it.oina![i]}</dd></div>)}</dl>}
      {it.dica && <p>{it.dica}</p>}
      {it.pin && pai && !it.dica?.includes('Fica em') && <p>Fica em: {minus(pai.pt)}.</p>}
      {it.nota && <p className="clinica"><b>Na clínica</b> {it.nota}</p>}
      {it.syn && it.syn.length > 0 && <p className="syn">Também vale: {it.syn.slice(0, 3).join(', ')}.</p>}
      {children}
      {nota || abre ? <label className="anota">Minha anotação<textarea rows={2} defaultValue={nota} key={it.id} autoFocus={abre && !nota} onBlur={(e) => anota(it.id, e.target.value)} placeholder="Um macete, a página do atlas, o que o professor falou" /></label> : <button className="texto" onClick={() => setAbre(true)}>Escrever uma anotação</button>}
    </div>
  )
}
export function Escolhe<V extends string | number>({ nome, valor, muda, opcoes }: { nome: string; valor: V; muda: (v: V) => void; opcoes: { v: V; t: string; desliga?: boolean }[] }) {
  return <div className="segmento" role="radiogroup" aria-label={nome}>{opcoes.map((o) => <label key={String(o.v)}><input type="radio" name={nome} checked={o.v === valor} disabled={o.desliga} onChange={() => muda(o.v)} /><span>{o.t}</span></label>)}</div>
}
