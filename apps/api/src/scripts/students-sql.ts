// Gera o SQL de importação dos alunos — para bancos sem conexão direta daqui (ex.: Supabase atrás de firewall).
// Uso: npm run students:sql -w @turma/api [-- caminho.csv]   →   grava data/private/alunos.sql (fora do git)
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { normalizeName } from '../lib/names'

const ROOT = resolve(import.meta.dirname, '../../../..')
const DEFAULT_CSV = resolve(ROOT, 'data/private/alunos.csv')
const OUTPUT = resolve(ROOT, 'data/private/alunos.sql')

const quote = (v: string) => `'${v.replace(/'/g, "''")}'`

async function main() {
  const file = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_CSV
  const lines = (await readFile(file, 'utf8')).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim().toLowerCase())
  const rows = lines.map((l) => {
    const cells = l.split(',').map((c) => c.trim())
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])) as Record<string, string>
  })

  const students = rows
    .map((r) => `(${quote(r.codigo ?? '')}, ${quote(r.nome ?? '')}, ${quote(normalizeName(r.nome ?? ''))}, ${quote((r.situacao || 'CURSANDO').toUpperCase())})`)
    .join(',\n  ')
  const memberships = rows
    .flatMap((r) => [r.turma, r.subturma].filter(Boolean).map((g) => `(${quote(r.codigo ?? '')}, ${quote(g as string)})`))
    .join(',\n  ')

  const sql = `-- Gerado por students-sql.ts — contém dados pessoais, NÃO versionar.
BEGIN;
INSERT INTO students (codigo, nome, nome_normalizado, situacao) VALUES
  ${students}
ON CONFLICT (cohort_id, codigo) WHERE deleted_at IS NULL
DO UPDATE SET nome = EXCLUDED.nome, nome_normalizado = EXCLUDED.nome_normalizado, situacao = EXCLUDED.situacao;

-- Turma e subturma refletem a última importação (divisões montadas pela liderança ficam).
UPDATE student_groups SET deleted_at = NOW()
WHERE deleted_at IS NULL
  AND group_id IN (SELECT id FROM class_groups WHERE kind IN ('turma', 'subturma'))
  AND student_id IN (SELECT id FROM students WHERE codigo IN (${rows.map((r) => quote(r.codigo ?? '')).join(', ')}));

INSERT INTO student_groups (student_id, group_id)
SELECT s.id, g.id
FROM (VALUES
  ${memberships}
) AS v(codigo, code)
JOIN students s ON s.codigo = v.codigo AND s.deleted_at IS NULL
JOIN terms t ON t.is_current AND t.deleted_at IS NULL
JOIN class_groups g ON g.term_id = t.id AND g.code = v.code AND g.deleted_at IS NULL;
COMMIT;

SELECT (SELECT count(*) FROM students WHERE deleted_at IS NULL) AS alunos,
       (SELECT count(*) FROM student_groups WHERE deleted_at IS NULL) AS vinculos_turma;
`
  await writeFile(OUTPUT, sql)
  console.log(`✔ ${rows.length} alunos → ${OUTPUT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
