import test from 'node:test'
import assert from 'node:assert/strict'
import { confere, mascara, fichas, assinatura } from '../src/texto.ts'

const vocab = new Set(['Artéria femoral', 'Músculo abdutor', 'Músculo adutor', 'glúteo máximo médio mínimo', 'superior inferior medial lateral anterior posterior', 'Ulna', 'fibular tibial', 'ílio íleo'].flatMap(fichas))
const c = (d, pt, o = {}) => confere(d, { pt, ...o }, vocab)

test('aceita variações de escrita', () => {
  for (const [d, pt] of [['femur', 'Fêmur'], ['FÊMUR ', 'Fêmur'], ['osso frontal', 'Osso frontal'], ['frontal', 'Osso frontal'], ['o deltoide', 'Músculo deltoide'], ['m. deltoide', 'Músculo deltoide'],
    ['primeira costela', 'Primeira costela'], ['1ª costela', 'Primeira costela'], ['costela 1', 'Primeira costela'], ['I costela', 'Primeira costela'], ['c7', 'Vértebra C7'],
    ['supraespinhal', 'Músculo supraespinal'], ['levantador da escapula', 'Músculo elevador da escápula'], ['abaixador do ângulo da boca', 'Músculo depressor do ângulo da boca'], ['colon ascendente', 'Colo ascendente'],
    ['nervo ciático', 'Nervo isquiático'], ['a. femoral', 'Artéria femoral'], ['metacarpal', 'Ossos metacarpais'], ['sacro espinhoso', 'Ligamento sacro-espinhoso'], ['sacroespinhoso', 'Ligamento sacro-espinhoso'], ['maximo gluteo', 'Músculo glúteo máximo']]) assert.equal(c(d, pt), 'certo', d + ' / ' + pt)
})
test('perdoa erro pequeno de digitação', () => {
  assert.equal(c('esternocleidomastoide', 'Músculo esternocleidomastóideo'), 'quase')
  assert.equal(c('gastrocnemeo', 'Músculo gastrocnêmio'), 'quase')
  assert.equal(c('escapla', 'Escápula'), 'quase')
  assert.equal(c('tibai', 'Tíbia'), 'quase')
})
test('não aceita estrutura parecida', () => {
  assert.equal(c('abdutor longo do polegar', 'Músculo adutor longo do polegar'), 'errado')
  assert.equal(c('veia femoral', 'Artéria femoral'), 'errado')
  assert.equal(c('glúteo médio', 'Músculo glúteo máximo'), 'errado')
  assert.equal(c('tibial superior', 'Artéria tibial anterior'), 'errado')
  assert.equal(c('ulna', 'Rádio'), 'errado')
  assert.equal(c('íleo', 'Ílio'), 'errado')
  assert.equal(c('segunda costela', 'Primeira costela'), 'errado')
  assert.equal(c('músculo', 'Músculo deltoide'), 'errado')
})
test('avisa quando falta um pedaço ou o lado', () => {
  assert.equal(c('gluteo', 'Músculo glúteo máximo'), 'incompleto')
  assert.equal(c('ventriculo', 'Ventrículo esquerdo'), 'lado')
  assert.equal(c('ventriculo direito', 'Ventrículo esquerdo'), 'errado')
  assert.equal(c('artéria renal', 'Artéria renal direita', { ladoLivre: true }), 'certo')
  assert.equal(c('  ', 'Fêmur'), 'vazio')
})
test('sinônimo, latim e nome do osso-pai', () => {
  assert.equal(c('omoplata', 'Escápula'), 'certo')
  assert.equal(c('scapula', 'Escápula', { la: 'Scapula' }), 'certo')
  assert.equal(c('tubérculo maior do úmero', 'Tubérculo maior', { contexto: ['Úmero'] }), 'certo')
})
test('máscara de letras', () => {
  assert.equal(mascara('Músculo deltoide', 0).texto, 'Músculo ________')
  assert.equal(mascara('Músculo deltoide', 1).texto, 'Músculo d_______')
  assert.equal(mascara('Osso do quadril', 2).texto, 'Osso do qu_____')
  assert.equal(mascara('Glúteo máximo', 3).texto, 'Gl____ m_____')
  assert.ok(mascara('Fêmur', 4).acabou)
})
test('assinatura ignora ordem e classe', () => assert.equal(assinatura('Artéria femoral profunda'), assinatura('profunda femoral')))
