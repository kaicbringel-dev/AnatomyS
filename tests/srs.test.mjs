import test from 'node:test'
import assert from 'node:assert/strict'
import { avalia, previsao, vencido, intervalo } from '../src/srs.ts'
const t = new Date(2026, 11, 22, 15).getTime(), DIA = 864e5

test('quem erra revê hoje e amanhã; quem acerta fácil espera mais', () => {
  const e = avalia(undefined, 1, t); assert.ok(vencido(e, t)); assert.equal(e.p, 1)
  const depois = avalia(e, 3, t + 6e5); assert.equal(depois.p, undefined)
  assert.ok(!vencido(depois, t + 6e5)); assert.ok(vencido(depois, t + DIA))
  const [d, b, f] = [2, 3, 4].map((n) => avalia(undefined, n, t).i); assert.ok(d >= 1 && d <= b && b < f, [d, b, f].join())
})
test('intervalos crescem com acertos e caem com erro', () => {
  let c = avalia(undefined, 3, t), agora = t; const is = [c.i]
  for (let k = 0; k < 4; k++) { agora = c.v + 36e5; c = avalia(c, 3, agora); is.push(c.i) }
  for (let k = 1; k < is.length; k++) assert.ok(is[k] > is[k - 1] || is[k] === 120, is.join())
  assert.equal(avalia(c, 1, c.v).i, 1); assert.equal(avalia(c, 1, c.v).l, 1)
})
test('erro de ontem ainda pendente volta a valer como revisão', () => {
  const e = avalia(undefined, 1, t); const c = avalia(e, 3, t + DIA); assert.equal(c.p, undefined); assert.ok(c.v > t + DIA)
})
test('textos de intervalo', () => { assert.equal(intervalo(1), 'amanhã'); assert.equal(intervalo(60), '2 meses'); assert.equal(previsao(undefined, t)[1], 'hoje') })
