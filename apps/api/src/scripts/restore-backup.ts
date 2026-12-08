// Restaura um backup diário (spec 0014) num Postgres 17 LOCAL e descartável (contêiner `turma-restore`, porta 5461),
// para conferir ou recuperar dados. Não toca no banco de desenvolvimento nem na produção.
// Uso:  npm run backup:restore -w @turma/api                → baixa o backup mais recente do GitHub e restaura
//       npm run backup:restore -w @turma/api -- arquivo.gpg → restaura um arquivo já baixado
// Precisa de: Docker, gpg (vem com o Git for Windows), gh (para baixar).
// Senha: variável BACKUP_PASSPHRASE ou o arquivo data/private/backup-passphrase (nunca versionado).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../../../..')
const DIR = join(ROOT, 'data/private/backups')
const REPO = 'WillenWorks/turma-medicina'
// Mesma versão do Supabase (o dump do pg_dump 17 não restaura no Postgres 16 do desenvolvimento).
const RESTORE = { container: 'turma-restore', image: 'postgres:17-alpine', user: 'turma', password: 'turma_restore', port: 5461 }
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

  const docker = (...args: string[]) => run('docker', args)
  try {
    docker('rm', '-f', RESTORE.container)
  } catch {
    // não existia
  }
  docker('run', '-d', '--name', RESTORE.container, '-e', `POSTGRES_USER=${RESTORE.user}`, '-e', `POSTGRES_PASSWORD=${RESTORE.password}`,
    '-e', `POSTGRES_DB=${TARGET_DB}`, '-p', `127.0.0.1:${RESTORE.port}:5432`, '-v', `${dirname(dump)}:/in`, RESTORE.image)
  const psql = (sql: string) => docker('exec', RESTORE.container, 'psql', '-U', RESTORE.user, '-d', TARGET_DB, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql)
  // Durante a inicialização o Postgres só escuta no socket local; pronto de verdade = aceita conexão TCP.
  for (let i = 0; ; i++) {
    try {
      execFileSync('docker', ['exec', RESTORE.container, 'pg_isready', '-h', '127.0.0.1', '-U', RESTORE.user, '-d', TARGET_DB], { stdio: 'ignore' })
      break
    } catch (err) {
      if (i > 90) throw new Error('O Postgres de restauração não subiu a tempo.', { cause: err })
      execFileSync(process.execPath, ['-e', 'setTimeout(() => {}, 1000)'])
    }
  }
  // O dump traz só o schema public; as extensões são criadas antes, nos mesmos schemas do Supabase.
  psql('CREATE SCHEMA IF NOT EXISTS extensions')
  psql('CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions')
  psql('CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public')
  // O dump tem "CREATE SCHEMA public", que já existe num banco novo: tira essa linha da lista de restauração.
  const file = `/in/${basename(dump)}`
  docker('exec', RESTORE.container, 'sh', '-c',
    `pg_restore -l ${file} | grep -v ' SCHEMA - public ' > /tmp/lista && pg_restore -U ${RESTORE.user} -d ${TARGET_DB} --no-owner --no-privileges --exit-on-error -L /tmp/lista ${file}`)
  rmSync(dump)

  const counts = psql(
    `SELECT string_agg(t || ': ' || n, E'\\n' ORDER BY t) FROM (VALUES
      ('users', (SELECT count(*) FROM users)), ('students', (SELECT count(*) FROM students)),
      ('events', (SELECT count(*) FROM events)), ('tasks', (SELECT count(*) FROM tasks)),
      ('class_logs', (SELECT count(*) FROM class_logs)), ('notifications', (SELECT count(*) FROM notifications)),
      ('schema_migrations', (SELECT count(*) FROM schema_migrations))) AS c(t, n)`,
  )
  console.log(`\nRestaurado em postgresql://${RESTORE.user}:${RESTORE.password}@localhost:${RESTORE.port}/${TARGET_DB}  Linhas:\n${counts}`)
  console.log(`\nQuando terminar: docker rm -f ${RESTORE.container}`)
}

try {
  main()
} catch (err) {
  console.error(`\n✖ ${(err as Error).message}`)
  process.exit(1)
}
