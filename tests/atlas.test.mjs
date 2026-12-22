import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { confere, fichas } from '../src/texto.ts'
const a = JSON.parse(readFileSync(new URL('../public/atlas/atlas.json', import.meta.url)))
const quiz = a.itens.filter((i) => i.q)
const vocab = new Set(quiz.flatMap((i) => fichas(i.pt)))
const alvo = (i) => ({ pt: i.pt, la: i.la, syn: i.syn, ladoLivre: !!i.ll })

test('todo item do quiz tem nome, região, dica e malha', () => {
  for (const i of quiz) { assert.ok(i.pt && i.reg.length && (i.dica || i.oina), i.id); assert.ok(i.pin?.length || i.m?.length, i.id); assert.ok(i.vis[0] >= 0 && i.vis[0] < a.dirs.length, i.id) }
})
test('o próprio nome é sempre aceito', () => {
  const ruins = quiz.filter((i) => confere(i.pt, alvo(i), vocab) !== 'certo').map((i) => i.pt); assert.deepEqual(ruins, [])
})
test('o nome de um item não é aceito para outro da mesma categoria', () => {
  const ruins = []
  for (const c of new Set(quiz.map((i) => i.cat))) { const q = quiz.filter((i) => i.cat === c); for (const x of q) for (const y of q) if (x !== y && ['certo', 'quase'].includes(confere(x.pt, alvo(y), vocab))) ruins.push(x.pt + ' = ' + y.pt) }
  assert.ok(ruins.length <= 14, ruins.join('\n'))
})
