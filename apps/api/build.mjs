// Bundle de produção. @turma/shared (TS cru do monorepo) entra no bundle; o resto fica em node_modules.
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const external = Object.keys(pkg.dependencies).filter((d) => d !== '@turma/shared')

await build({
  entryPoints: [
    'src/server.ts',
    'src/db/migrate.ts',
    'src/db/seed.ts',
    // Ferramentas usadas na VPS (deploy/scripts): alunos fictícios no dev e cópia dos arquivos do Supabase.
    'src/scripts/import-students.ts',
    'src/scripts/grant-access.ts',
    'src/scripts/copy-storage-to-disk.ts',
  ],
  outdir: 'dist',
  entryNames: '[name]',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external,
  sourcemap: true,
  logLevel: 'info',
})
