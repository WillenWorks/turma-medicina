// Bundle de produção. @turma/shared (TS cru do monorepo) entra no bundle; o resto fica em node_modules.
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const external = Object.keys(pkg.dependencies).filter((d) => d !== '@turma/shared')

await build({
  entryPoints: ['src/server.ts', 'src/db/migrate.ts', 'src/db/seed.ts'],
  outdir: 'dist',
  entryNames: '[name]',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external,
  sourcemap: true,
  logLevel: 'info',
})
