import { useCallback, useEffect, useRef, useState } from 'react'
import { carregaAtlas, type Atlas } from './atlas.ts'
import { Cena } from './cena.ts'
import { muda, semEspaco, useDados, vencidos, type Pergunta } from './dados.ts'
import { Estudar } from './telas/Estudar.tsx'
import { Sessao } from './telas/Sessao.tsx'
import { Prova } from './telas/Prova.tsx'
import { Explorar } from './telas/Explorar.tsx'
import { Progresso } from './telas/Progresso.tsx'
import { Sobre } from './telas/Sobre.tsx'
import { Icone } from './pecas.tsx'

export type Rota = 'estudar' | 'revisar' | 'explorar' | 'progresso' | 'sobre'
export interface Rodada { perguntas: Pergunta[]; prova: boolean; titulo: string; n: number }
const lerRota = (): Rota => { const r = location.hash.replace(/^#\/?/, '').split('/')[0]; return (['revisar', 'explorar', 'progresso', 'sobre'] as string[]).includes(r) ? (r as Rota) : 'estudar' }
export const vai = (r: string) => { location.hash = '#/' + (r === 'estudar' ? '' : r) }

export function App() {
  const d = useDados(), [rota, setRota] = useState<Rota>(lerRota), [atlas, setAtlas] = useState<Atlas | null>(null), [erro, setErro] = useState('')
  const [cena, setCena] = useState<Cena | null>(null), [rodada, setRodada] = useState<Rodada | null>(null), canvas = useRef<HTMLCanvasElement>(null)
  const carrega = useCallback(() => { setErro(''); carregaAtlas().then(setAtlas, () => setErro('Não consegui baixar o atlas. Confira a internet e tente de novo.')) }, [])
  useEffect(carrega, [carrega])
  useEffect(() => { const f = () => { setRota(lerRota()); setRodada(null) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => {
    if (!atlas || !canvas.current) return
    let c: Cena
    try { c = new Cena(canvas.current, atlas) } catch { setErro('Este navegador não conseguiu abrir o corpo em 3D. Atualize o navegador ou ative o WebGL.'); return }
    setCena(c); if (import.meta.env.DEV) Object.assign(window, { cena: c, atlas })
    // Com o app aberto e calmo, guarda o restante para funcionar sem internet.
    const t = setTimeout(() => { void atlas.baixaTudo(); void navigator.storage?.persist?.() }, 9000)
    return () => { clearTimeout(t); c.fim(); setCena(null) }
  }, [atlas])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const f = () => { const e = d.tema === 'escuro' || (d.tema === 'auto' && mq.matches); document.documentElement.dataset.tema = e ? 'escuro' : 'claro'; cena?.tema(e); document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', e ? '#0F1B18' : '#E3EBE7')) }
    f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f)
  }, [d.tema, cena])

  const comeca = (perguntas: Pergunta[], prova: boolean, titulo: string) => { if (perguntas.length) setRodada({ perguntas, prova, titulo, n: (rodada?.n ?? 0) + 1 }) }
  const rev = atlas ? vencidos(atlas).length : 0, comPalco = !!rodada || rota === 'estudar' || rota === 'explorar'
  const pronto = atlas && cena
  const abas: [Rota, string, Parameters<typeof Icone>[0]['n']][] = [['estudar', 'Estudar', 'estudar'], ['revisar', 'Revisar', 'revisar'], ['explorar', 'Explorar', 'explorar'], ['progresso', 'Progresso', 'progresso']]

  return (
    <div className={`app ${rodada ? 'em-sessao' : 'rota-' + rota} ${comPalco ? 'com-palco' : 'sem-palco'}`}>
      {!rodada && (
        <header className="topo">
          <a className="marca" href="#/">AnatomyS</a>
          <nav className="abas" aria-label="Seções">
            {abas.map(([r, nome, ic]) => (
              <a key={r} href={r === 'estudar' ? '#/' : '#/' + r} aria-current={rota === r ? 'page' : undefined}>
                <Icone n={ic} /><span>{nome}</span>{r === 'revisar' && rev > 0 && <b className="conta" aria-label={`${rev} para revisar`}>{rev > 99 ? '99+' : rev}</b>}
              </a>
            ))}
          </nav>
          <button className="icone tema" onClick={() => muda({ tema: document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro' })} aria-label="Trocar entre claro e escuro"><Icone n="tema" /></button>
        </header>
      )}
      <div className="palco">
        <canvas ref={canvas} aria-label="Corpo humano em 3D. Arraste para girar, use dois dedos ou a roda para aproximar." role="img" />
        {!pronto && !erro && comPalco && <p className="carregando">Preparando o corpo…</p>}
      </div>
      {erro ? <main className="painel"><div className="vazio"><h1>Algo não abriu</h1><p>{erro}</p><button className="principal" onClick={() => location.reload()}>Tentar de novo</button></div></main>
        : !pronto ? <main className="painel" aria-busy="true" />
        : rodada ? (rodada.prova ? <Prova key={rodada.n} atlas={atlas} cena={cena} rodada={rodada} sair={() => setRodada(null)} refazer={comeca} /> : <Sessao key={rodada.n} atlas={atlas} cena={cena} rodada={rodada} sair={() => setRodada(null)} refazer={comeca} />)
        : rota === 'estudar' ? <Estudar atlas={atlas} cena={cena} comeca={comeca} />
        : rota === 'explorar' ? <Explorar atlas={atlas} cena={cena} />
        : rota === 'sobre' ? <Sobre />
        : <Progresso atlas={atlas} comeca={comeca} soRevisar={rota === 'revisar'} />}
      {semEspaco() && <p className="aviso" role="alert">O navegador não deixou salvar o progresso. Libere espaço ou saia da janela anônima.</p>}
    </div>
  )
}
