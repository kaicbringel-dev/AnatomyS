import { useMemo, useRef, useState } from 'react'
import { CATS, type Atlas } from '../atlas.ts'
import { chave, dados, dia, muda, sequencia, useDados, valida, vencidos, type Pergunta } from '../dados.ts'
import { firme, intervalo } from '../srs.ts'

const DIA = 864e5
export function Progresso({ atlas, comeca, soRevisar }: { atlas: Atlas; comeca: (p: Pergunta[], prova: boolean, t: string) => void; soRevisar: boolean }) {
  const d = useDados(), rev = vencidos(atlas), arq = useRef<HTMLInputElement>(null), [msg, setMsg] = useState('')
  const hoje = useMemo(() => { const x = new Date(); x.setHours(0, 0, 0, 0); return x.getTime() }, [])
  const semana = Array.from({ length: 7 }, (_, i) => { const t = hoje + i * DIA; return { t, n: Object.values(d.cartoes).filter((c) => (i === 0 ? c.v < t + DIA : c.v >= t && c.v < t + DIA)).length } }), maior = Math.max(1, ...semana.map((s) => s.n))
  const dificeis = Object.entries(d.cartoes).filter(([, c]) => c.l > 0 || c.d > 6.5 || c.p).sort((a, b) => b[1].l - a[1].l || b[1].d - a[1].d).slice(0, 12).flatMap(([k, c]) => { const it = atlas.porId.get(k.slice(2)); return it ? [{ k, it, c }] : [] })
  const linhas = CATS.map((c) => { const l = atlas.itens.filter((i) => i.q && i.cat === c.id); let f = 0, a = 0; for (const i of l) { const x = d.cartoes[chave('d', i.id)] ?? d.cartoes[chave('e', i.id)]; if (x) { if (firme(x)) f++; else a++ } } return { ...c, total: l.length, f, a } })
  const seq = sequencia(d.dias), [hf, hc] = d.dias[dia()] ?? [0, 0], vistas = Object.keys(d.cartoes).length

  const exporta = () => { const u = URL.createObjectURL(new Blob([JSON.stringify(dados())], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `anatomys-${dia()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); setMsg('Cópia salva nos seus downloads.') }
  const importa = async (f?: File) => { if (!f) return; let g = null; try { g = valida(JSON.parse(await f.text())) } catch { /* inválido */ } if (!g) { setMsg('Esse arquivo não é uma cópia do AnatomyS.'); return } if (confirm(`Trocar o progresso deste aparelho pela cópia, que tem ${Object.keys(g.cartoes).length} estruturas estudadas?`)) { muda(g); setMsg('Progresso restaurado.') } }

  const Previsao = <section><h2>Próximos dias</h2><ol className="semana">{semana.map((s, i) => <li key={s.t} title={`${s.n} para revisar`}><span>{s.n || ''}</span><i style={{ height: `${(s.n / maior) * 100}%` }} className={s.n ? '' : 'zero'} /><small>{i === 0 ? 'Hoje' : new Date(s.t).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</small></li>)}</ol></section>
  const Dificeis = dificeis.length > 0 && <section><h2>As que mais escapam</h2><ul className="lista">{dificeis.map(({ k, it, c }) => <li key={k}><span>{it.pt}</span><small>{c.l > 0 ? `esqueceu ${c.l} ${c.l === 1 ? 'vez' : 'vezes'}` : 'difícil'}, volta {c.p ? 'hoje' : intervalo(Math.round((c.v - hoje) / DIA)).replace(/^(\d)/, 'em $1')}</small></li>)}</ul><button className="secundario" onClick={() => comeca(dificeis.map(({ k, it }) => ({ it, t: k[0] as 'd' | 'e' })), false, 'As que mais escapam')}>Treinar estas</button></section>

  if (soRevisar) return (
    <main className="pagina">
      {rev.length ? <><h1>{rev.length === 1 ? '1 estrutura para revisar' : `${rev.length} estruturas para revisar`}</h1><p>São as que estão quase saindo da memória. Rever agora é o que fixa.</p><button className="principal" onClick={() => comeca(rev.slice(0, 30), false, 'Revisão do dia')}>{rev.length > 30 ? 'Revisar 30 agora' : 'Revisar agora'}</button></>
        : <><h1>{vistas ? 'Nada para revisar hoje' : 'Sua revisão aparece aqui'}</h1><p>{vistas ? 'Volte amanhã, ou aproveite para aprender estruturas novas.' : 'Estude uma primeira rodada. O que você errar volta logo, o que acertar volta depois de alguns dias.'}</p><a className="principal" href="#/">Escolher o que estudar</a></>}
      {vistas > 0 && Previsao}{Dificeis}
    </main>
  )
  return (
    <main className="pagina">
      <h1>{vistas ? `${vistas} ${vistas === 1 ? 'estrutura estudada' : 'estruturas estudadas'}` : 'Seu progresso começa na primeira rodada'}</h1>
      <p>{hf ? `Hoje: ${hf} respostas, ${hc} certas.` : 'Hoje você ainda não estudou.'} {seq > 1 && `${seq} dias seguidos.`}</p>
      <section><h2>Por sistema</h2>
        <p className="legenda"><span><i className="firme" />Firme na memória</span> <span><i className="apr" />Aprendendo</span> <span><i className="novo" />Ainda não vista</span></p>
        <table className="sistemas-prog"><thead className="oculto"><tr><th>Sistema</th><th>Andamento</th><th>Firmes</th><th>Aprendendo</th><th>Total</th></tr></thead><tbody>{linhas.map((l) => <tr key={l.id} title={`${l.f} firmes, ${l.a} aprendendo, ${l.total - l.f - l.a} por ver`}><th scope="row">{l.nome}</th><td className="trilha"><div>{l.f > 0 && <i className="firme" style={{ flexGrow: l.f }} />}{l.a > 0 && <i className="apr" style={{ flexGrow: l.a }} />}<i className="novo" style={{ flexGrow: l.total - l.f - l.a }} /></div></td><td className="num">{l.f + l.a} de {l.total}</td></tr>)}</tbody></table></section>
      {vistas > 0 && Previsao}{Dificeis}
      <section><h2>Cópia de segurança</h2><p>O progresso fica só neste aparelho. Salve uma cópia para levar a outro ou para não perder.</p>
        <div className="ajudas"><button onClick={exporta}>Salvar cópia</button><button onClick={() => arq.current?.click()}>Restaurar cópia</button><input ref={arq} type="file" accept="application/json,.json" hidden onChange={(e) => { void importa(e.target.files?.[0]); e.target.value = '' }} /></div>{msg && <p role="status" className="recado">{msg}</p>}</section>
      <section><h2>Aparência</h2><div className="ajudas">{([['auto', 'Igual ao aparelho'], ['claro', 'Claro'], ['escuro', 'Escuro']] as const).map(([v, t]) => <button key={v} aria-pressed={d.tema === v} onClick={() => muda({ tema: v })}>{t}</button>)}</div></section>
      <p><a href="#/sobre">Sobre o AnatomyS, créditos e como instalar</a></p>
    </main>
  )
}
