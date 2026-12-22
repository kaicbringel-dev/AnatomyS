// Abre um FBX no Node usando o carregador do three.js.
import { readFileSync } from 'node:fs'
globalThis.window ??= globalThis
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) }
globalThis.self ??= globalThis
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')

export function loadFbx(path) {
  const b = readFileSync(path)
  const warn = console.warn
  console.warn = () => {}
  const g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  console.warn = warn
  g.updateMatrixWorld(true)
  return g
}
