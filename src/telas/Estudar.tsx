import { useEffect, useMemo } from 'react'
import { CATS, REGIOES, cat, type Atlas, type Cat } from '../atlas.ts'
import type { Cena } from '../cena.ts'
import { conjunto, mudaEscolha, montaSessao, situacao, useDados, type Escolha, type Pergunta } from '../dados.ts'
import { encenaEscolha } from '../vistas.ts'
import { COR, Escolhe, Icone } from '../pecas.tsx'

const areas = (regs: number[]) => (!regs.length ? 'do corpo inteiro' : regs.length === 1 ? REGIOES[regs[0]].de : regs.length === 2 ? REGIOES[regs[0]].de + ' e ' + REGIOES[regs[1]].de : `de ${regs.length} áreas`)
export function titulo(e: Escolha, n: number) {
  const c = e.cats.length === 1 ? cat(e.cats[0]) : null
  return `${n} ${c ? (n === 1 ? c.um : c.varios) : n === 1 ? 'estrutura' : 'estruturas'} ${areas(e.regs)}`
}

export function Estudar({ atlas, cena, comeca }: { atlas: Atlas; cena: Cena; comeca: (p: Pergunta[], prova: boolean, t: string) => void }) {
  const d = useDados(), e = d.escolha
  const itens = useMemo(() => conjunto(atlas, e), [atlas, e])
  const contagem = useMemo(() => Object.fromEntries(CATS.map((c) => [c.id, conjunto(atlas, { ...e, cats: [c.id] }).length])), [atlas, e])
  const s = situacao(itens, e.modo === 'encontrar' ? 'e' : 'd'), n = Math.min(e.tam, itens.length)
  const kc = e.cats.join(), kr = e.regs.join()
  useEffect(() => { void encenaEscolha(cena, e.cats, e.regs) }, [cena, kc, kr]) // eslint-disable-line
  const area = (r: number) => mudaEscolha({ regs: e.regs.includes(r) ? e.regs.filter((x) => x !== r) : [...e.regs, r].sort((a, b) => a - b) })
  useEffect(() => {
    cena.soCorpo = true; cena.margens({}); cena.aoTocar = (_, i) => { const r = i >= 0 ? atlas.itens[i].reg[0] : -1; if (r >= 0) area(r) }
    return () => { cena.aoTocar = null; cena.soCorpo = false }
  })
  const alterna = (c: Cat) => { const l = e.cats.includes(c) ? e.cats.filter((x) => x !== c) : [...e.cats, c]; if (l.length) mudaEscolha({ cats: l }) }
  const semToque = e.cats.every((c) => c === 'acidentes')
  return (
    <main className="painel estudar">
      <div className="rola">
        <h1>O que vamos estudar?</h1>
        <fieldset><legend>Sistemas</legend>
          <div className="sistemas">{CATS.map((c) => (
            <label key={c.id} className="sistema"><input type="checkbox" checked={e.cats.includes(c.id)} onChange={() => alterna(c.id)} /><i style={{ background: COR[c.id] }} /><span>{c.nome}</span><small>{contagem[c.id]}</small></label>
          ))}</div>
        </fieldset>
        <fieldset><legend>Área do corpo</legend>
          <p className="ajuda">Toque no corpo ou escolha aqui. Dá para juntar várias.</p>
          <div className="chips">
            <button aria-pressed={!e.regs.length} onClick={() => mudaEscolha({ regs: [] })}>Corpo inteiro</button>
            {REGIOES.map((r, i) => <button key={r.nome} aria-pressed={e.regs.includes(i)} onClick={() => area(i)}>{r.nome}</button>)}
          </div>
        </fieldset>
        <fieldset><legend>Nível</legend>
          <Escolhe nome="Nível" valor={e.niv} muda={(niv) => mudaEscolha({ niv })} opcoes={[{ v: 1, t: 'Básico' }, { v: 2, t: 'Intermediário' }, { v: 3, t: 'Tudo' }]} />
        </fieldset>
        <fieldset><legend>Como</legend>
          <Escolhe nome="Modo" valor={e.modo} muda={(modo) => mudaEscolha({ modo })} opcoes={[{ v: 'digitar', t: 'Digitar o nome' }, { v: 'encontrar', t: 'Achar no corpo', desliga: semToque }, { v: 'prova', t: 'Prova prática' }]} />
          <p className="ajuda">{e.modo === 'digitar' ? 'A estrutura aparece e você escreve o nome. Dá para pedir dica.' : e.modo === 'encontrar' ? 'O nome aparece e você toca na estrutura certa.' : 'Como na gincana: 45 segundos por estação, sem dica, com o resultado só no fim.'}</p>
        </fieldset>
        <fieldset><legend>Quantas</legend>
          <Escolhe nome="Quantidade" valor={e.tam} muda={(tam) => mudaEscolha({ tam })} opcoes={[10, 20, 40, 80].map((v) => ({ v, t: String(v) }))} />
        </fieldset>
      </div>
      <div className="acao">
        {n ? <><button className="principal" onClick={() => { const p = montaSessao(atlas, e); comeca(p, e.modo === 'prova', titulo(e, p.length)) }}>{e.modo === 'prova' ? 'Começar prova com' : 'Estudar'} {titulo(e, n)}</button>
          <p className="ajuda">{itens.length > n ? `${itens.length} no total. ` : ''}{e.modo === 'prova' ? 'Os erros entram na sua revisão.' : s.rev + s.novos === 0 ? 'Tudo em dia aqui. Esta rodada adianta a revisão.' : [s.rev && `${s.rev} para revisar`, s.novos && `${s.novos} nov${e.cats.length === 1 && !cat(e.cats[0]).fem ? 'o' : 'a'}${s.novos === 1 ? '' : 's'}`].filter(Boolean).join(' e ') + '.'}</p></>
          : <p className="ajuda">{e.niv < 3 ? <>Não há nada neste nível para essa combinação. <button className="texto" onClick={() => mudaEscolha({ niv: 3 })}>Mostrar tudo</button></> : 'Essa área não tem estruturas desse sistema. Escolha outra área ou outro sistema.'}</p>}
      </div>
      <button className="icone recentra" onClick={() => cena.recentra()} aria-label="Centralizar o corpo"><Icone n="centro" /></button>
    </main>
  )
}
