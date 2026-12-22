import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Escreve o sw.js com a lista de arquivos do build, para o app abrir sem internet. */
function semInternet(): Plugin {
  let saida = ''
  return {
    name: 'sem-internet', apply: 'build',
    configResolved(c) { saida = c.build.outDir },
    closeBundle() {
      const todos = (readdirSync(saida, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => relative(saida, join(f.parentPath, f.name)).replaceAll('\\', '/'))
      const app = todos.filter((f) => !/\.bin$|^sw\.js$|\.map$|^\./.test(f)).sort(), h = createHash('sha256')
      const modelo = readFileSync('tools/sw.js', 'utf8'); h.update(modelo); for (const f of app) h.update(f).update(readFileSync(join(saida, f)))
      const atlas = JSON.parse(readFileSync(join(saida, 'atlas/atlas.json'), 'utf8')) as { v: string }
      writeFileSync(join(saida, 'sw.js'), modelo.replace('__VERSAO__', h.digest('hex').slice(0, 10)).replace('__ATLAS__', atlas.v).replace('__ARQUIVOS__', JSON.stringify(['./', ...app.filter((f) => f !== 'index.html')])))
    },
  }
}

// base relativa: o site funciona em qualquer endereço ou subpasta.
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
export default defineConfig({ base: './', define: { __APP_VERSAO__: JSON.stringify(version) }, plugins: [react(), semInternet()], build: { target: 'es2022', chunkSizeWarningLimit: 900 } })
