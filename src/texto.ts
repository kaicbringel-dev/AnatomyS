// Correção das respostas digitadas e máscaras de letras das dicas.

const SEM_VALOR = new Set('a o as os e em no na nos nas ao aos do da de dos das d para com pelo pela'.split(' '))
// Palavras de classe: podem ser omitidas, mas não podem contradizer a resposta.
const CLASSE = new Set('osso musculo arteria veia nervo linfonodo regiao ligamento glandula vertebra articulacao'.split(' '))
const OPCIONAL = new Set([...CLASSE, 'parte', 'lado'])
const LADO: Record<string, 'd' | 'e'> = { direito: 'd', direita: 'd', dir: 'd', esquerdo: 'e', esquerda: 'e', esq: 'e' }
const ORDINAL: Record<string, string> = {}
;[['primeir', 'i', '1'], ['segund', 'ii', '2'], ['terceir', 'iii', '3'], ['quart', 'iv', '4'], ['quint', 'v', '5'], ['sext', 'vi', '6'], ['setim', 'vii', '7'], ['oitav', 'viii', '8'], ['non', 'ix', '9'], ['decim', 'x', '10']].forEach(([p, r, n]) => {
  for (const f of [p + 'o', p + 'a', r, n + 'o', n + 'a', n]) ORDINAL[f] = n
})
Object.assign(ORDINAL, { xi: '11', xii: '12', '11a': '11', '12a': '12', '11o': '11', '12o': '12' })
// Nomes antigos ou populares que valem como o termo atual.
const TROCA: Record<string, string> = {
  abaixador: 'depressor', levantador: 'elevador', colon: 'colo', ciatico: 'isquiatico', peroneiro: 'fibular', peroneo: 'fibular', peroneal: 'fibular', peronio: 'fibula',
  cubito: 'ulna', rotula: 'patela', omoplata: 'escapula', hallux: 'halux', estribo: 'estribo', nodo: 'linfonodo', ganglio: 'ganglio', espinhal: 'espinal', gluteu: 'gluteo',
}
const ABREV: Record<string, string> = { m: 'musculo', mm: 'musculo', n: 'nervo', nn: 'nervo', a: 'arteria', aa: 'arteria', v: 'veia', vv: 'veia', lig: 'ligamento', ligg: 'ligamento', gl: 'glandula', r: 'ramo', art: 'arteria' }

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function canon(w: string): string {
  if (ORDINAL[w]) return ORDINAL[w]
  w = w.replace(/espinh/g, 'espin').replace(/y/g, 'i').replace(/ph/g, 'f')
  if (w.length > 3) {
    if (/ais$/.test(w)) w = w.slice(0, -3) + 'al'
    else if (/eis$/.test(w)) w = w.slice(0, -3) + 'el'
    else if (/oes$/.test(w)) w = w.slice(0, -3) + 'ao'
    else if (/s$/.test(w)) w = w.slice(0, -1)
  }
  return TROCA[w] ?? w
}

export function fichas(s: string): string[] {
  let t = semAcento(s.replace(/ª/g, 'a').replace(/º|°/g, 'o')).toLowerCase()
  t = t.replace(/(^|\s)([a-z]{1,4})\.(?=\s|[a-z])/g, (m, e, w) => (ABREV[w] ? e + ABREV[w] + ' ' : m))
  t = t.replace(/\bdecim[oa] (primeir|segund)[oa]\b/g, (_, p) => (p === 'primeir' ? '11' : '12'))
  return t.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !SEM_VALOR.has(w)).map(canon)
}

export function distancia(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 9
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
const folga = (n: number) => (n >= 10 ? 2 : n >= 5 ? 1 : 0)

export interface Alvo { pt: string; la?: string; syn?: string[]; ladoLivre?: boolean; contexto?: string[] }
export type Veredito = 'certo' | 'quase' | 'incompleto' | 'lado' | 'errado' | 'vazio'

interface Chave { nucleo: string[]; opc: string[]; lado: string }
function chave(s: string): Chave {
  const f = fichas(s), nucleo: string[] = [], opc: string[] = []; let lado = ''
  for (const w of f) { if (LADO[w]) lado = LADO[w]; else if (OPCIONAL.has(w)) opc.push(w); else nucleo.push(w) }
  // "Dente" é dispensável só quando o resto já diz que é dente.
  if (nucleo.some((w) => /molar|incisivo|canino/.test(w))) { const i = nucleo.indexOf('dente'); if (i >= 0) opc.push(...nucleo.splice(i, 1)) }
  if (!nucleo.length) return { nucleo: opc, opc: [], lado }
  return { nucleo, opc, lado }
}

/** Compara duas listas de palavras sem ligar para a ordem. Devolve sobras e se houve erro de digitação. */
function casa(dig: string[], alvo: string[], vocab: Set<string>) {
  const falta = [...alvo], extra: string[] = []; let typo = false
  const resto: string[] = []
  for (const w of dig) { const i = falta.indexOf(w); if (i >= 0) falta.splice(i, 1); else resto.push(w) }
  for (const w of resto) {
    let bi = -1, bd = 9
    if (!vocab.has(w)) falta.forEach((x, i) => { const d = distancia(w, x); if (d < bd) { bd = d; bi = i } })
    if (bi >= 0 && bd <= folga(Math.max(w.length, falta[bi].length))) { falta.splice(bi, 1); typo = true } else extra.push(w)
  }
  return { falta, extra, typo }
}

export function confere(digitado: string, alvo: Alvo, vocab: Set<string> = new Set()): Veredito {
  const d = chave(digitado)
  if (!d.nucleo.length) return 'vazio'
  let melhor: Veredito = 'errado'
  const ordem: Veredito[] = ['errado', 'incompleto', 'lado', 'quase', 'certo']
  const sobe = (v: Veredito) => { if (ordem.indexOf(v) > ordem.indexOf(melhor)) melhor = v }
  const ctx = new Set((alvo.contexto ?? []).flatMap((c) => fichas(c)))
  for (const nome of [alvo.pt, ...(alvo.syn ?? []), ...(alvo.la ? [alvo.la] : [])]) {
    const a = chave(nome)
    if (!a.nucleo.length) continue
    // Classe trocada (veia no lugar de artéria) é erro.
    const cd = d.opc.filter((w) => CLASSE.has(w)), ca = [...a.opc, ...a.nucleo].filter((w) => CLASSE.has(w))
    if (cd.length && ca.length && !cd.some((w) => ca.includes(w))) continue
    let r = casa(d.nucleo, a.nucleo, vocab)
    const junto = d.nucleo.join(''), aj = a.nucleo.join('')
    if (junto === aj) r = { falta: [], extra: [], typo: false }
    else if (r.falta.length + r.extra.length && d.nucleo.length !== a.nucleo.length && !/\d/.test(junto) && r.extra.length && r.extra.every((w) => !vocab.has(w)) && distancia(junto, aj) <= folga(aj.length)) r = { falta: [], extra: [], typo: true }
    const extra = r.extra.filter((w) => !ctx.has(w))
    if (extra.length) continue
    if (r.falta.length) { if (r.falta.length < a.nucleo.length) sobe('incompleto'); continue }
    if (!alvo.ladoLivre && a.lado) { if (!d.lado) { sobe('lado'); continue } if (d.lado !== a.lado) continue }
    sobe(r.typo ? 'quase' : 'certo')
  }
  return melhor
}

/** Assinatura usada para descobrir se o que foi digitado é o nome de outra estrutura. */
export const assinatura = (s: string) => { const k = chave(s); return [...k.nucleo].sort().join(' ') + (k.lado ? ' ' + k.lado : '') }

const LIVRES = new Set([...SEM_VALOR, ...OPCIONAL, 'musculos', 'ossos', 'ligamentos', 'ramo', 'ramos', 'linfonodos', 'nervos', 'arterias', 'veias'])
/** Mostra n letras do nome; palavras de ligação e de classe ficam sempre à vista. */
export function mascara(nome: string, n: number): { texto: string; acabou: boolean } {
  const ps = nome.split(/([^\p{L}\p{N}]+)/u)
  let alvos = ps.map((p, i) => ({ p, i })).filter(({ p, i }) => i % 2 === 0 && p && !LIVRES.has(semAcento(p).toLowerCase()))
  if (!alvos.length) alvos = ps.map((p, i) => ({ p, i })).filter(({ p, i }) => i % 2 === 0 && p.length > 2)
  const ver = new Map(alvos.map((a) => [a.i, 0])); let k = n
  const maior = Math.max(...alvos.map((a) => a.p.length))
  for (let c = 0; c < maior && k > 0; c++) for (const a of alvos) { if (k <= 0) break; if (c < a.p.length) { ver.set(a.i, c + 1); k-- } }
  const total = alvos.reduce((s, a) => s + a.p.length, 0)
  return { texto: ps.map((p, i) => (ver.has(i) ? [...p].map((ch, j) => (j < ver.get(i)! ? ch : '_')).join('') : p)).join(''), acabou: n >= total - 1 }
}
