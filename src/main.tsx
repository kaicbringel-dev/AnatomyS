import '@fontsource-variable/atkinson-hyperlegible-next/wght.css'
import '@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css'
import './estilos.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'

// Com o teclado aberto, o app ocupa só a parte visível da tela (o iOS não encolhe a página sozinho).
const vv = window.visualViewport
const altura = () => { const h = vv?.height ?? innerHeight; document.documentElement.style.setProperty('--alt', h + 'px'); document.documentElement.classList.toggle('teclado', innerHeight - h > 140 || h < 430); if (vv && vv.offsetTop) scrollTo(0, 0) }
altura(); vv?.addEventListener('resize', altura); addEventListener('resize', altura)

createRoot(document.getElementById('raiz')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, inicio = performance.now(), tinha = !!sw.controller
  // Versão nova só entra na abertura do app, nunca no meio de uma rodada.
  sw.addEventListener('controllerchange', () => { if (tinha && performance.now() - inicio < 6000 && !document.querySelector('.em-sessao')) location.reload() })
  addEventListener('load', () => { sw.register(import.meta.env.BASE_URL + 'sw.js').then((r) => { r.waiting?.postMessage('atualiza') }).catch(() => {}) })
}
