import { useEffect, useRef, useState } from 'react'
import type { Atlas } from '../atlas.ts'
import type { Cena } from '../cena.ts'
import type { Rodada } from '../App.tsx'
import { registra, type Pergunta } from '../dados.ts'
import { confere, type Veredito } from '../texto.ts'
import { encena } from '../vistas.ts'
import { Ficha, Icone, Latim, pergunta } from '../pecas.tsx'
import { alvoDe } from './Sessao.tsx'

const SEG = 45
/** Prova prática: estações cronometradas, sem dica, correção só no fim. */
export function Prova({ atlas, cena, rodada, sair, refazer }: { atlas: Atlas; cena: Cena; rodada: Rodada; sair: () => void; refazer: (p: Pergunta[], prova: boolean, t: string) => void }) {
  const ps = rodada.perguntas, [k, setK] = useState(0), [resp, setResp] = useState<string[]>([]), [texto, setTexto] = useState(''), [resta, setResta] = useState(SEG), campo = useRef<HTMLInputElement>(null), [ver, setVer] = useState<number | null>(null)
  const atual = useRef(''); atual.current = texto
  const passa = () => { setResp((r) => [...r, atual.current]); setTexto(''); setK((x) => x + 1) }
  useEffect(() => {
    if (k >= ps.length) return
    cena.margens({}); cena.aoTocar = null; void encena(cena, ps[k].it); campo.current?.focus({ preventScroll: true }); setResta(SEG)
    const fim = Date.now() + SEG * 1000, t = setInterval(() => { const s = Math.ceil((fim - Date.now()) / 1000); setResta(Math.max(0, s)); if (s <= 0) { clearInterval(t); passa() } }, 250)
    return () => clearInterval(t)
  }, [k]) // eslint-disable-line
  const certo = (v: Veredito) => v === 'certo' || v === 'quase'
  const notas = resp.map((r, i) => certo(confere(r, alvoDe(atlas, ps[i].it), atlas.vocab)))
  const gravou = useRef(false)
  useEffect(() => { if (resp.length === ps.length && !gravou.current) { gravou.current = true; ps.forEach((p, i) => registra('d', p.it, notas[i] ? 3 : 1)) } }, [resp]) // eslint-disable-line

  if (k >= ps.length) {
    const n = notas.filter(Boolean).length, erradas = ps.filter((_, i) => notas[i] === false), v = ver === null ? null : ps[ver].it
    return (
      <main className="painel fim"><div className="rola">
        <h1>Nota {(n / ps.length * 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</h1><p>{n} de {ps.length} estações certas. Toque em uma para rever no corpo.</p>
        <ol className="lista correcao">{ps.map((p, i) => <li key={i}><button aria-expanded={ver === i} onClick={() => { setVer(ver === i ? null : i); void encena(cena, p.it, { marca: notas[i] ? 'certo' : 'alvo' }) }}><b className={notas[i] ? 'ok' : 'nao'}>{notas[i] ? 'Certa' : 'Errada'}</b><span>{p.it.pt}{!notas[i] && <small>Você escreveu: {resp[i]?.trim() || 'nada'}</small>}</span></button>{v && ver === i && <><Latim it={v} /><Ficha atlas={atlas} it={v} /></>}</li>)}</ol>
      </div><div className="acao">{erradas.length > 0 && <button className="principal" onClick={() => refazer(erradas, false, 'Erros da prova')}>Estudar os erros</button>}<button className={erradas.length ? 'secundario' : 'principal'} onClick={sair}>Voltar</button></div></main>
    )
  }
  return (
    <main className="painel sessao prova">
      <div className="barra"><button className="icone" onClick={sair} aria-label="Abandonar a prova"><Icone n="fechar" /></button><span className="num">Estação {k + 1} de {ps.length}</span><span className={'relogio' + (resta <= 10 ? ' curto' : '')} role="timer">{resta} s</span><button className="icone" onClick={() => cena.recentra()} aria-label="Voltar ao ângulo inicial"><Icone n="centro" /></button></div>
      <div className="rola"><form onSubmit={(e) => { e.preventDefault(); passa() }}>
        <h1><label htmlFor="resp">{pergunta(ps[k].it)}</label></h1>
        <div className="linha"><input id="resp" ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder="Nome da estrutura" /><button className="principal">{k + 1 === ps.length ? 'Entregar' : 'Próxima'}</button></div>
        <p className="ajuda">Sem dica. A correção aparece no fim.</p>
      </form></div>
    </main>
  )
}
