// Restaura um backup diário (spec 0014) num banco LOCAL separado, `turma_restore`, para conferir ou recuperar dados.
// Uso:  npm run backup:restore -w @turma/api                → baixa o backup mais recente do GitHub e restaura
//       npm run backup:restore -w @turma/api -- arquivo.gpg → restaura um arquivo já baixado
// Precisa de: Docker (banco local rodando), gpg (vem com o Git for Windows), gh (para baixar).
// Senha: variável BACKUP_PASSPHRASE ou o arquivo data/private/backup-passphrase (nunca versionado).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../../../..')
const DIR = join(ROOT, 'data/private/backups')
const REPO = 'WillenWorks/turma-medicina'
const LOCAL = { container: 'turma-medicina-db', user: 'turma', password: process.env.POSTGRES_PASSWORD ?? 'turma_dev', port: 5460 }
const TARGET_DB = 'turma_restore'

const run = (cmd: string, args: string[], input?: string) =>
  execFileSync(cmd, args, { input, stdio: [input === undefined ? 'inherit' : 'pipe', 'pipe', 'inherit'], encoding: 'utf8' })

function passphrase(): string {
  const fromEnv = process.env.BACKUP_PASSPHRASE
  if (fromEnv) return fromEnv
  const file = join(ROOT, 'data/private/backup-passphrase')
  if (existsSync(file)) return readFileSync(file, 'utf8').trim()
  throw new Error('Senha do backup não encontrada: defina BACKUP_PASSPHRASE ou crie data/private/backup-passphrase.')
}

function downloadLatest(): string {
  const runId = run('gh', ['run', 'list', '-R', REPO, '--workflow', 'backup.yml', '--status', 'success', '--limit', '1', '--json', 'databaseId', '-q', '.[0].databaseId']).trim()
  if (!runId) throw new Error('Nenhum backup concluído encontrado no GitHub Actions.')
  const dest = join(DIR, `run-${runId}`)
  rmSync(dest, { recursive: true, force: true })
  run('gh', ['run', 'download', runId, '-R', REPO, '--dir', dest])
  const file = readdirSync(dest, { recursive: true, withFileTypes: true }).find((f) => f.isFile() && f.name.endsWith('.gpg'))
  if (!file) throw new Error('O artefato baixado não tem arquivo .gpg.')
  console.log(`Baixado o backup da execução ${runId}.`)
  return join(file.parentPath, file.name)
}

function main() {
  mkdirSync(DIR, { recursive: true })
  const encrypted = process.argv[2] ? resolve(process.argv[2]) : downloadLatest()
  const dump = join(dirname(encrypted), basename(encrypted, '.gpg'))
  run('gpg', ['--batch', '--yes', '--quiet', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', '--output', dump, '--decrypt', encrypted], passphrase())
  console.log(`Decifrado: ${dump} (${Math.round(statSync(dump).size / 1024)} KB)`)

  const psql = (sql: string, db = 'postgres') => run('docker', ['exec', LOCAL.container, 'psql', '-U', LOCAL.user, '-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql])
  psql(`DROP DATABASE IF EXISTS ${TARGET_DB} WITH (FORCE)`)
  psql(`CREATE DATABASE ${TARGET_DB}`)
  // pg_dump 17 gera arquivo que o pg_restore 16 do banco local não lê: restaura com a imagem 17.
  const url = `postgresql://${LOCAL.user}:${LOCAL.password}@host.docker.internal:${LOCAL.port}/${TARGET_DB}`
  run('docker', ['run', '--rm', '-v', `${dirname(dump)}:/in`, 'postgres:17-alpine', 'pg_restore', '--no-owner', '--no-privileges', '--exit-on-error', `--dbname=${url}`, `/in/${basename(dump)}`])
  rmSync(dump)

  const counts = psql(
    `SELECT string_agg(t || ': ' || n, E'\\n' ORDER BY t) FROM (VALUES
      ('users', (SELECT count(*) FROM users)), ('students', (SELECT count(*) FROM students)),
      ('events', (SELECT count(*) FROM events)), ('tasks', (SELECT count(*) FROM tasks)),
      ('class_logs', (SELECT count(*) FROM class_logs)), ('notifications', (SELECT count(*) FROM notifications)),
      ('schema_migrations', (SELECT count(*) FROM schema_migrations))) AS c(t, n)`,
    TARGET_DB,
  )
  console.log(`\nRestaurado no banco local "${TARGET_DB}" (porta ${LOCAL.port}). Linhas:\n${counts}`)
}

try {
  main()
} catch (err) {
  console.error(`\n✖ ${(err as Error).message}`)
  process.exit(1)
}
