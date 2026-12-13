// Migração para a VPS: copia os arquivos de Materiais do Supabase Storage para a pasta local (volume da API).
// Os caminhos vêm do próprio banco (materials.storage_path), já restaurado na VPS; o caminho no disco é o mesmo
// do bucket, então os links continuam valendo. Idempotente: arquivo que já existe com o mesmo tamanho é pulado.
// Uso (no container da API, com DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e LOCAL_UPLOAD_DIR):
//   node apps/api/dist/copy-storage-to-disk.js
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import pg from 'pg'
import { STORAGE_PATH_PATTERN } from '../lib/storage-rules'

const need = (name: string) => {
  const v = process.env[name]
  if (!v) throw new Error(`Defina ${name}.`)
  return v
}

async function main() {
  const databaseUrl = need('DATABASE_URL')
  const base = `${need('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1`
  const key = need('SUPABASE_SERVICE_ROLE_KEY')
  const bucket = process.env.STORAGE_BUCKET || 'materiais'
  const root = resolve(need('LOCAL_UPLOAD_DIR'))

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 })
  // Inclui apagados ainda no prazo de desfazer (o arquivo só sai depois da limpeza periódica).
  const { rows } = await pool.query<{ storage_path: string; size_bytes: string | null }>(
    `SELECT storage_path, size_bytes FROM materials WHERE storage_path IS NOT NULL ORDER BY storage_path`,
  )
  await pool.end()

  let copied = 0
  let skipped = 0
  const failed: string[] = []
  for (const row of rows) {
    const path = row.storage_path
    if (!STORAGE_PATH_PATTERN.test(path)) {
      failed.push(`${path} (caminho fora do padrão)`)
      continue
    }
    const file = resolve(join(root, path))
    if (!file.startsWith(root + sep)) {
      failed.push(`${path} (fora da pasta)`)
      continue
    }
    const expected = row.size_bytes === null ? null : Number(row.size_bytes)
    const current = await stat(file).catch(() => null)
    if (current && (expected === null || current.size === expected)) {
      skipped++
      continue
    }
    const res = await fetch(`${base}/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    if (!res.ok) {
      failed.push(`${path} (HTTP ${res.status})`)
      continue
    }
    const data = Buffer.from(await res.arrayBuffer())
    if (expected !== null && data.length !== expected) {
      failed.push(`${path} (tamanho ${data.length}, esperado ${expected})`)
      continue
    }
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
    copied++
  }

  console.log(`Arquivos no banco: ${rows.length} · copiados: ${copied} · já estavam: ${skipped} · falhas: ${failed.length}`)
  for (const f of failed) console.log(`  ✖ ${f}`)
  if (failed.length) process.exit(1)
}

main().catch((err) => {
  console.error(`✖ ${(err as Error).message}`)
  process.exit(1)
})
