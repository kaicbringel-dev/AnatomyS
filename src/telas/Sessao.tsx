import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Atlas, Item } from '../atlas.ts'
import type { Cena, Marca } from '../cena.ts'
import type { Rodada } from '../App.tsx'
import { chave, dados, registra, type Pergunta } from '../dados.ts'
import { previsao, type Nota } from '../srs.ts'
import { confere, mascara } from '../texto.ts'
import { encena, encenaBusca, encenaInsercoes, malhasDe } from '../vistas.ts'
import { Ficha, Icone, Latim, minus, pergunta } from '../pecas.tsx'

type Fase = 'pergunta' | 'certo' | 'errado'
export const alvoDe = (a: Atlas, it: Item) => ({ pt: it.pt, la: it.la, syn: it.syn, ladoLivre: !!it.ll, contexto: a.pai(it) ? [a.pai(it)!.pt] : [] })
const dicaDe = (it: Item) => (it.oina ? `Ação: ${minus(it.oina[3])}. Inervação: ${it.oina[2].replace(/\.$/, '')}.` : it.dica ?? '')

export function Sessao({ atlas, cena, rodada, sair, refazer }: { atlas: Atlas; cena: Cena; rodada: Rodada; sair: () => void; refazer: (p: Pergunta[], prova: boolean, t: string) => void }) {
  const [fila, setFila] = useState(rodada.perguntas), [k, setK] = useState(0), [fase, setFase] = useState<Fase>('pergunta')
  const [texto, setTexto] = useState(''), [letras, setLetras] = useState(0), [comDica, setComDica] = useState(false), [recado, setRecado] = useState(''), [outro, setOutro] = useState<Item | undefined>(), [tent, setTent] = useState(0), [ins, setIns] = useState(false)
  const [erros, setErros] = useState<Pergunta[]>([]), [acertos, setAcertos] = useState(0), campo = useRef<HTMLInputElement>(null), prox = useRef<HTMLButtonElement>(null)
  const total = rodada.perguntas.length, q = fila[k] as Pergunta | undefined, it = q?.it, buscar = q?.t === 'e'

  useEffect(() => { // nova pergunta
    if (!it) return
    cena.margens({}); cena.soCorpo = false; void (buscar ? encenaBusca(cena, it) : encena(cena, it))
    if (!buscar) campo.current?.focus({ preventScroll: true })
  }, [k]) // eslint-disable-line

  const revela = useCallback((f: Fase, o?: Item) => {
    if (!it) return
    setFase(f); setOutro(o); void encena(cena, it, { marca: f === 'certo' ? 'certo' : 'alvo', outro: o, anima: buscar && f === 'errado', pulsa: f === 'errado' })
    setTimeout(() => prox.current?.focus({ preventScroll: true }), 60)
  }, [it, cena, buscar])

  useEffect(() => { // toque no modo de achar
    if (!it || !buscar || fase !== 'pergunta') { cena.aoTocar = null; return }
    cena.aoTocar = (m, i) => {
      if (m < 0) return
      if (malhasDe(atlas, it).includes(m)) { setRecado(''); revela('certo'); return }
      const t = atlas.itens[i]; if (tent >= 1) { revela('errado', t); return }
      setTent(tent + 1); setRecado(`Você tocou em: ${minus(t.pt)}. Tente mais uma vez.`); const mk = new Map<number, Marca>(); malhasDe(atlas, t).forEach((x) => mk.set(x, 'outro')); cena.marca(mk)
    }
    return () => { cena.aoTocar = null }
  }, [cena, it, buscar, fase, tent, atlas, revela])

  if (!it || !q) return <Fim acertos={acertos} total={total} erros={erros} sair={sair} refazer={() => refazer(erros, false, 'Erros da rodada')} />

  const responde = () => {
    const v = confere(texto, alvoDe(atlas, it), atlas.vocab)
    if (v === 'vazio') { setRecado('Escreva o nome ou peça uma dica.'); return }
    if (v === 'incompleto' && tent < 2) { setTent(tent + 1); setRecado('Está no caminho. Falta completar o nome.'); return }
    if (v === 'lado' && tent < 2) { setTent(tent + 1); setRecado('Quase. Falta dizer se é direito ou esquerdo.'); return }
    if (v === 'certo' || v === 'quase') { setRecado(v === 'quase' ? 'Confira a grafia.' : ''); revela('certo'); return }
    const o = atlas.achaNome(texto, it.cat), meu = malhasDe(atlas, it)
    // Disse só um pedaço do que está marcado (uma cabeça do músculo, um dente do grupo).
    if (o && o !== it && !o.pin && tent < 2 && malhasDe(atlas, o).every((m) => meu.includes(m))) { setTent(tent + 1); setRecado('Isso é só uma parte. Qual é o nome do conjunto marcado?'); return }
    setRecado(''); revela('errado', o && o !== it ? o : undefined)
  }
  const avanca = (nota: Nota) => {
    const repetida = fila.slice(0, k).some((x) => x.it === it && x.t === q.t)
    registra(q.t, it, nota)
    // Tudo no mesmo toque: no iPhone, o teclado só continua aberto se o foco vier na hora.
    flushSync(() => {
    setFase('pergunta'); setTexto(''); setLetras(0); setComDica(false); setRecado(''); setOutro(undefined); setTent(0); setIns(false)
    if (nota === 1) { const f = [...fila]; f.splice(Math.min(f.length, k + 4), 0, q); if (!repetida) setErros((e) => [...e, q]); setFila(f) } else if (!repetida) setAcertos((a) => a + 1)
    setK(k + 1)
    })
    campo.current?.focus({ preventScroll: true })
  }
  const ajudou = letras > 0 || comDica, m = mascara(it.pt, letras), pv = previsao(dados().cartoes[chave(q.t, it.id)])
  const sugerida: Nota = ajudou || tent > 0 ? 2 : 3
  const feitas = new Set(fila.slice(0, k).map((x) => x.it.id)).size

  return (
    <main className={`painel sessao fase-${fase}`} onKeyDown={(e) => { if (fase === 'certo' && !(e.target instanceof HTMLTextAreaElement) && '1234'.includes(e.key)) avanca(+e.key as Nota) }}>
      <div className="barra">
        <button className="icone" onClick={sair} aria-label="Sair da rodada"><Icone n="fechar" /></button>
        <div className="andamento" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas} aria-label="Andamento"><i style={{ width: `${(feitas / total) * 100}%` }} /></div>
        <span className="num">{Math.min(feitas + 1, total)} de {total}</span>
        <button className="icone" onClick={() => cena.recentra()} aria-label="Voltar ao ângulo inicial"><Icone n="centro" /></button>
      </div>
      <div className="rola">
        {fase === 'pergunta' && buscar && <>
          <p className="chamada">Toque no corpo em</p><h1>{it.pt}</h1><Latim it={it} />
          {recado && <p className="recado" role="status">{recado}</p>}
          {comDica && <p className="dica">{dicaDe(it)}</p>}
          <div className="ajudas">{!comDica && dicaDe(it) && <button onClick={() => setComDica(true)}>Dica</button>}<button onClick={() => revela('errado')}>Não sei</button></div>
        </>}
        {fase === 'pergunta' && !buscar && <form onSubmit={(e) => { e.preventDefault(); responde() }}>
          <h1><label htmlFor="resp">{pergunta(it)}</label></h1>
          <div className="linha"><input id="resp" ref={campo} value={texto} onChange={(e) => { setTexto(e.target.value); setRecado('') }} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" placeholder="Nome da estrutura" /><button className="principal">Conferir</button></div>
          {recado && <p className="recado" role="status">{recado}</p>}
          {letras > 0 && <p className="mascara" aria-label={'Letras reveladas: ' + m.texto.replace(/_/g, ' ')}>{m.texto.split(' ').map((w, i) => <span key={i}>{w}</span>)}</p>}
          {comDica && <p className="dica">{dicaDe(it)}</p>}
          <div className="ajudas">
            {!comDica && dicaDe(it) && <button type="button" onClick={() => setComDica(true)}>Dica</button>}
            <button type="button" disabled={m.acabou && letras > 0} onClick={() => { setLetras(letras + 1); campo.current?.focus() }}>{letras ? 'Mais uma letra' : 'Primeira letra'}</button>
            <button type="button" onClick={() => revela('errado')}>Não sei</button>
          </div>
        </form>}
        {fase !== 'pergunta' && <div className="resposta" role="status">
          <p className={'veredito ' + fase}>{fase === 'certo' ? <><Icone n="certo" />Certo{recado && `. ${recado}`}</> : outro && buscar ? <>Você tocou em {minus(outro.pt)}{!outro.pin && ', em laranja'}. O certo era:</> : outro ? <>Não é {minus(outro.pt)}{!outro.pin && ', que aparece em laranja'}. É:</> : 'A resposta é'}</p>
          <h1>{it.pt}</h1><Latim it={it} />
          <Ficha atlas={atlas} it={it}>
            {it.ins && <button className="texto" onClick={() => { setIns(!ins); void (ins ? encena(cena, it, { pulsa: false }) : encenaInsercoes(cena, it)) }}>{ins ? 'Voltar ao músculo' : 'Ver origem e inserção no osso'}</button>}
            {ins && <p className="legenda"><span><i className="or" />Origem</span> <span><i className="inz" />Inserção</span></p>}
          </Ficha>
        </div>}
      </div>
      {fase === 'certo' && <div className="acao notas"><p>Foi difícil lembrar?</p>
        <div>{([[2, 'Difícil'], [3, 'Bom'], [4, 'Fácil']] as [Nota, string][]).map(([n, t]) => <button key={n} ref={n === sugerida ? prox : undefined} className={n === sugerida ? 'principal' : 'secundario'} onClick={() => avanca(n)}>{t}<small>{pv[n]}</small></button>)}</div>
        <button className="texto" onClick={() => avanca(1)}>Eu não sabia, repetir nesta rodada</button></div>}
      {fase === 'errado' && <div className="acao"><button className="principal" ref={prox} onClick={() => avanca(1)}>Continuar</button>
        <p className="ajuda">Volta daqui a pouco e de novo amanhã.{texto.trim() && !buscar && !outro && <> <button className="texto" onClick={() => { setRecado(''); revela('certo') }}>Foi só digitação</button></>}</p></div>}
    </main>
  )
}

function Fim({ acertos, total, erros, sair, refazer }: { acertos: number; total: number; erros: Pergunta[]; sair: () => void; refazer: () => void }) {
  return (
    <main className="painel fim"><div className="rola">
      <h1>{erros.length === 0 ? `Você acertou as ${total}` : `${acertos} de ${total} de primeira`}</h1>
      {erros.length > 0 ? <><p>Estas voltam amanhã na sua revisão:</p><ul className="lista">{erros.map((p) => <li key={p.t + p.it.id}><span>{p.it.pt}</span></li>)}</ul></> : <p>Cada uma volta no dia certo para você não esquecer.</p>}
    </div><div className="acao">{erros.length > 0 && <button className="principal" onClick={refazer}>Repetir os erros agora</button>}<button className={erros.length ? 'secundario' : 'principal'} onClick={sair}>Escolher outra rodada</button></div></main>
  )
}
