import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REGIOES, cat, type Atlas, type Item, type Malha, type Sis } from '../atlas.ts'
import type { Cena, Corte, Marca, Modo } from '../cena.ts'
import { semAcento } from '../texto.ts'
import { encenaInsercoes, malhasDe, mira, miraRegioes, veu } from '../vistas.ts'
import { Escolhe, Ficha, Icone, Latim, minus } from '../pecas.tsx'

type Mapa = Partial<Record<Sis, Modo>>
const CAMADAS: { nome: string; sis: Mapa; cam?: number }[] = [
  { nome: 'Pele', sis: { superficie: 1 } },
  { nome: 'Músculos superficiais', sis: { musculos: 1, ossos: 1, sentidos: 1 }, cam: 1 },
  { nome: 'Músculos intermédios', sis: { musculos: 1, ossos: 1, sentidos: 1, articulacoes: 1 }, cam: 2 },
  { nome: 'Músculos profundos', sis: { musculos: 1, ossos: 1, sentidos: 1, articulacoes: 1 }, cam: 3 },
  { nome: 'Vasos e nervos', sis: { arterias: 1, veias: 1, nervos: 1, ossos: 1, sentidos: 1 } },
  { nome: 'Órgãos', sis: { orgaos: 1, encefalo: 1, ossos: 2 } },
  { nome: 'Ossos', sis: { ossos: 1, articulacoes: 1 } },
]
const SISTEMAS: [Sis, string][] = [['superficie', 'Pele'], ['fascias', 'Fáscias e bolsas'], ['musculos', 'Músculos'], ['arterias', 'Artérias'], ['veias', 'Veias'], ['nervos', 'Nervos'], ['linfaticos', 'Linfáticos'], ['orgaos', 'Órgãos'], ['encefalo', 'Encéfalo e medula'], ['sentidos', 'Olho e orelha'], ['articulacoes', 'Articulações'], ['ossos', 'Ossos']]
const camadaDe = (a: Atlas, it: Item) => it.sis === 'superficie' ? 0 : it.sis === 'fascias' ? 1 : it.sis === 'musculos' ? Math.max(1, Math.min(...it.m!.map((k) => a.malhas[k].cam || 3))) : ['arterias', 'veias', 'nervos', 'linfaticos'].includes(it.sis) ? 4 : ['orgaos', 'encefalo', 'sentidos'].includes(it.sis) ? 5 : 6
const EIXOS = [{ nome: 'Sagital', eixo: 0, a: -60, b: 60, i: 0, inv: true }, { nome: 'Coronal', eixo: 2, a: -16, b: 18, i: 0, inv: false }, { nome: 'Axial', eixo: 1, a: 2, b: 174, i: 120, inv: false }] as const

export function Explorar({ atlas, cena }: { atlas: Atlas; cena: Cena }) {
  const [cam, setCam] = useState(0), [sis, setSis] = useState<Mapa>(CAMADAS[0].sis), [reg, setReg] = useState(-1), [sel, setSel] = useState<Item | null>(null)
  const [fora, setFora] = useState<Set<number>>(new Set()), [so, setSo] = useState<Item | null>(null), [extra, setExtra] = useState<Set<number>>(new Set()), [ins, setIns] = useState(false)
  const [folha, setFolha] = useState<'' | 'sistemas' | 'corte'>(''), [corte, setCorte] = useState<{ e: number; pos: number; inv: boolean } | null>(null), [busca, setBusca] = useState(''), [dica, setDica] = useState<{ t: string; x: number; y: number } | null>(null)
  const cartao = useRef<HTMLElement>(null), tocou = useRef<{ m: number } | null>(null)

  const modo = useCallback((m: Malha): Modo => {
    if (fora.has(m.n)) return 0
    if (so) return malhasDe(atlas, so).includes(m.n) ? 1 : m.sis === 'ossos' ? 2 : 0
    if (extra.has(m.n)) return 1
    if (reg >= 0 && !(m.item >= 0 && atlas.itens[m.item].reg.includes(reg))) return 0
    if (veu(atlas, m) && !(m.sis === 'superficie' && !corte)) return 0
    if (m.sis === 'musculos' && m.cam < (CAMADAS[cam].cam ?? 1)) return 0
    return sis[m.sis] ?? 0
  }, [atlas, cam, sis, reg, fora, so, extra, corte])

  useEffect(() => {
    if (ins && sel) { void encenaInsercoes(cena, sel); return }
    const l = new Set<Sis>((Object.keys(sis) as Sis[]).filter((s) => sis[s])); if (so) l.add(so.sis).add('ossos'); for (const k of extra) l.add(atlas.malhas[k].sis)
    void cena.mostra([...l], modo).then((ok) => {
      if (!ok) return
      const mk = new Map<number, Marca>(); if (sel && !sel.pin) malhasDe(atlas, sel).forEach((k) => mk.set(k, 'alvo'))
      cena.marca(mk); cena.alfinete(sel?.pin ? sel.pin[0] : null)
    })
  }, [cena, atlas, modo, sis, sel, so, extra, ins])
  useEffect(() => { cena.soCorpo = false; cena.olha(miraRegioes(reg < 0 ? [] : [reg]), 800) }, [cena, reg])
  useEffect(() => () => cena.corte(null), [cena])
  useEffect(() => { const e = corte ? EIXOS[corte.e] : null; cena.corte(corte && e ? { eixo: e.eixo, pos: corte.pos, inv: corte.inv } as Corte : null) }, [cena, corte])
  useEffect(() => {
    cena.aoTocar = (m, i) => { if (ins) return; tocou.current = { m }; setSel(i < 0 ? null : atlas.itens[i]); setBusca('') }
    cena.aoPassar = (i, x, y) => setDica(i < 0 || ins ? null : { t: atlas.itens[i].pt, x, y })
    return () => { cena.aoTocar = null; cena.aoPassar = null }
  }, [cena, atlas, ins])
  useEffect(() => { // o cartão cobre parte do palco: recentra no espaço livre
    const p = cena.canvas.parentElement!, estreito = p.clientWidth < 820, h = sel && cartao.current ? cartao.current.offsetHeight : 0
    cena.margens(estreito ? { b: Math.min(h, p.clientHeight * 0.5), t: 56 } : { r: sel ? 400 : 0, l: 150 })
    if (sel && tocou.current) { const ms = malhasDe(atlas, sel).map((k) => atlas.malhas[k]), m = ms.find((x) => x.n === tocou.current!.m) ?? ms[0]; if (m) cena.traz(sel.pin ? [sel.pin[0][0], sel.pin[0][1], sel.pin[0][2]] : m.c) }
    tocou.current = null; return () => cena.margens({})
  }, [cena, sel, ins])

  /** Vira o corpo para a face do corte ficar de frente. */
  const miraCorte = (e: number, inv: boolean) => { const s = inv ? -1 : 1, d: number = EIXOS[e].eixo; cena.olha({ ...(d === 1 ? { c: [0, EIXOS[e].i, 0] as [number, number, number], r: 34 } : miraRegioes(reg < 0 ? [] : [reg])), dir: d === 0 ? [s * 0.95, 0.08, 0.3] : d === 2 ? [0.12, 0.05, s] : [0.1, s * 0.8, 0.6] }, 800) }
  const vaiCamada = (k: number) => { setCam(k); setSis(CAMADAS[k].sis); setSo(null); setExtra(new Set()); setIns(false); if (sel && camadaDe(atlas, sel) < k) setSel(null) }
  const vaiItem = (it: Item) => {
    const k = camadaDe(atlas, it), ms = malhasDe(atlas, it)
    setBusca(''); setIns(false); setSo(null); setSel(it); setCam(k); setSis(CAMADAS[k].sis); setExtra(new Set(ms)); setFora((f) => new Set([...f].filter((x) => !ms.includes(x)))); if (reg >= 0 && !it.reg.includes(reg)) setReg(-1)
    setTimeout(() => cena.olha(mira(atlas, it), 900), 60)
  }
  const achados = useMemo(() => {
    const q = semAcento(busca).toLowerCase().trim(); if (q.length < 2) return []
    const nota = (i: Item) => { const n = [i.pt, ...(i.syn ?? []), i.la ?? ''].map((x) => semAcento(x).toLowerCase()); return n.some((x) => x.startsWith(q)) ? 0 : n.some((x) => x.includes(' ' + q)) ? 1 : n.some((x) => x.includes(q)) ? 2 : 9 }
    return atlas.itens.filter((i) => i.q).map((i) => [nota(i) + i.niv * 0.2 + i.pt.length / 200, i] as const).filter(([n]) => n < 5).sort((a, b) => a[0] - b[0]).slice(0, 14).map((x) => x[1])
  }, [busca, atlas])
  const pinos = useMemo(() => (sel && !sel.pin ? atlas.itens.filter((i) => i.pin && i.q && i.pai === sel.i) : []), [sel, atlas])
  const alterado = fora.size > 0 || !!so || extra.size > 0, pai = sel ? atlas.pai(sel) : undefined

  return (
    <main className={`explorar${sel ? ' com-cartao' : ''}`}>
      <h1 className="oculto">Explorar o corpo</h1>
      <div className="procura">
        <label className="campo"><Icone n="busca" /><input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar" aria-label="Procurar uma estrutura" onKeyDown={(e) => { if (e.key === 'Enter' && achados[0]) vaiItem(achados[0]) }} /></label>
        <select aria-label="Área do corpo" value={reg} onChange={(e) => setReg(+e.target.value)}><option value={-1}>Corpo inteiro</option>{REGIOES.map((r, i) => <option key={r.nome} value={i}>{r.nome}</option>)}</select>
        {busca.trim().length > 1 && <ul className="achados">{achados.map((i) => <li key={i.i}><button onClick={() => vaiItem(i)}><span>{i.pt}</span><small>{cat(i.cat).nome}</small></button></li>)}{!achados.length && <li className="ajuda">Nada com esse nome. Tente outra parte da palavra.</li>}</ul>}
      </div>
      <div className="trilho" role="radiogroup" aria-label="Camada do corpo">
        {CAMADAS.map((c, k) => <label key={c.nome} className={k < cam ? 'passou' : ''}><input type="radio" name="camada" checked={cam === k} onChange={() => vaiCamada(k)} onClick={() => { if (cam === k) vaiCamada(k) }} /><i /><span>{c.nome}</span></label>)}
      </div>
      <div className="ferramentas">
        {alterado && <button onClick={() => { setFora(new Set()); setSo(null); setExtra(new Set()) }}>Mostrar tudo</button>}
        <button aria-pressed={folha === 'sistemas'} onClick={() => setFolha(folha === 'sistemas' ? '' : 'sistemas')}><Icone n="camadas" />Sistemas</button>
        <button aria-pressed={!!corte} onClick={() => { if (corte) { setCorte(null); setFolha(''); setSis(CAMADAS[cam].sis) } else { setCorte({ e: 0, pos: EIXOS[0].i, inv: EIXOS[0].inv }); setFolha('corte'); setSo(null); miraCorte(0, EIXOS[0].inv); setSis({ superficie: 1, musculos: 1, arterias: 1, veias: 1, nervos: 1, orgaos: 1, encefalo: 1, sentidos: 1, articulacoes: 1, ossos: 1 }) } }}><Icone n="corte" />Corte</button>
        <button onClick={() => cena.gira()}><Icone n="virar" />Virar</button>
        <button aria-label="Centralizar" onClick={() => { cena.olha(sel ? mira(atlas, sel) : miraRegioes(reg < 0 ? [] : [reg]), 600) }}><Icone n="centro" /><span>Centralizar</span></button>
      </div>
      {folha === 'sistemas' && <section className="folha" aria-label="Sistemas visíveis"><header><h2>Sistemas</h2><button className="icone" onClick={() => setFolha('')} aria-label="Fechar"><Icone n="fechar" /></button></header>
        {SISTEMAS.map(([s, nome]) => <div className="linha-sis" key={s}><span>{nome}</span><Escolhe nome={'Ver ' + nome} valor={(sis[s] ?? 0) as Modo} muda={(v) => setSis({ ...sis, [s]: v })} opcoes={[{ v: 1 as Modo, t: 'Ver' }, { v: 2 as Modo, t: 'Contorno' }, { v: 0 as Modo, t: 'Tirar' }]} /></div>)}</section>}
      {folha === 'corte' && corte && <section className="folha" aria-label="Plano de corte"><header><h2>Corte</h2><button className="icone" onClick={() => setFolha('')} aria-label="Fechar painel e manter o corte"><Icone n="fechar" /></button></header>
        <Escolhe nome="Plano" valor={corte.e} muda={(e) => { setCorte({ e, pos: EIXOS[e].i, inv: EIXOS[e].inv }); miraCorte(e, EIXOS[e].inv) }} opcoes={EIXOS.map((x, i) => ({ v: i, t: x.nome }))} />
        <input type="range" aria-label="Posição do corte" min={EIXOS[corte.e].a} max={EIXOS[corte.e].b} step={0.25} value={corte.pos} onChange={(e) => setCorte({ ...corte, pos: +e.target.value })} />
        <button className="texto" onClick={() => { setCorte({ ...corte, inv: !corte.inv }); miraCorte(corte.e, !corte.inv) }}>Ver o outro lado</button></section>}
      {dica && !folha && <span className="flutua" style={{ left: dica.x, top: dica.y }}>{dica.t}</span>}
      {sel ? <section className="cartao" ref={cartao} aria-label={sel.pt}>
        <header><div><h2>{sel.pt}</h2><Latim it={sel} /></div><button className="icone" onClick={() => { setSel(null); setIns(false) }} aria-label="Fechar"><Icone n="fechar" /></button></header>
        <div className="rola">
          <div className="ajudas">
            <button aria-pressed={so === sel} onClick={() => setSo(so === sel ? null : sel)}>{so === sel ? 'Mostrar o resto' : 'Isolar'}</button>
            {!sel.pin && <button onClick={() => { setFora(new Set([...fora, ...malhasDe(atlas, sel)])); setSo(null); setSel(null) }}>Esconder</button>}
            {sel.ins && <button aria-pressed={ins} onClick={() => setIns(!ins)}>{ins ? 'Voltar ao músculo' : 'Origem e inserção'}</button>}
          </div>
          {ins && <p className="legenda"><span><i className="or" />Origem</span> <span><i className="inz" />Inserção</span></p>}
          <Ficha atlas={atlas} it={sel} key={sel.i}>{pai && !sel.pin && <p>{sel.cat === 'veias' ? 'Drena para' : ['arterias', 'nervos'].includes(sel.cat) ? 'Vem de' : 'Faz parte de'}: <button className="texto" onClick={() => vaiItem(pai)}>{minus(pai.pt)}</button></p>}{sel.pin && pai && <button className="texto" onClick={() => vaiItem(pai)}>Ver {minus(pai.pt)}</button>}</Ficha>
          {pinos.length > 0 && <details open={pinos.length < 9}><summary>Pontos para conhecer nesta peça ({pinos.length})</summary><ul className="pinos">{pinos.sort((a, b) => a.niv - b.niv).map((p) => <li key={p.i}><button onClick={() => vaiItem(p)}>{p.pt}</button></li>)}</ul></details>}
        </div>
      </section> : <p className="convite">Toque em uma estrutura para saber o que é.</p>}
    </main>
  )
}
