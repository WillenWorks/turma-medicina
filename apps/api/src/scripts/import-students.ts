// Importa o relatório de alunos (CSV) — uso: npm run import:alunos [-- caminho.csv]
// Colunas: codigo,nome,turma,subturma,semestre,situacao
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { loadConfig } from '../config'
import { createDb } from '../db/client'
import { classGroups, studentGroups, students, terms } from '../db/schema'
import { normalizeName } from '../lib/names'

const DEFAULT_CSV = resolve(import.meta.dirname, '../../../../data/private/alunos.csv')

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim().toLowerCase())
  return lines.map((line) => {
    const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
  })
}

async function main() {
  const file = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_CSV
  const rows = parseCsv(await readFile(file, 'utf8'))
  const config = loadConfig()
  const { db, pool } = createDb(config.DATABASE_URL, config.DATABASE_SSL)
  try {
    await db.transaction(async (tx) => {
      const [term] = await tx.select().from(terms).where(and(eq(terms.isCurrent, true), isNull(terms.deletedAt)))
      if (!term) {
        throw new Error('Nenhum período atual. Rode "npm run db:seed" antes.')
      }
      const groups = await tx
        .select({ id: classGroups.id, code: classGroups.code })
        .from(classGroups)
        .where(and(eq(classGroups.termId, term.id), isNull(classGroups.deletedAt), inArray(classGroups.kind, ['turma', 'subturma'])))
      const groupId = new Map(groups.map((g) => [g.code, g.id]))

      let created = 0
      let updated = 0
      for (const r of rows) {
        if (!r.codigo || !r.nome) {
          console.warn('Linha ignorada (sem código/nome):', r)
          continue
        }
        const values = { codigo: r.codigo, nome: r.nome, nomeNormalizado: normalizeName(r.nome), situacao: (r.situacao || 'CURSANDO').toUpperCase() }
        const [existing] = await tx.select({ id: students.id }).from(students).where(and(eq(students.codigo, r.codigo), isNull(students.deletedAt)))
        const studentId = existing
          ? (await tx.update(students).set(values).where(eq(students.id, existing.id)).returning({ id: students.id }))[0]?.id
          : (await tx.insert(students).values(values).returning({ id: students.id }))[0]?.id
        if (!studentId) {
          throw new Error(`aluno ${r.codigo} não salvo`)
        }
        existing ? updated++ : created++

        // Turma e subturma refletem sempre a última importação; divisões (montadas pela liderança) ficam.
        const importedGroups = [...groupId.values()]
        await tx
          .update(studentGroups)
          .set({ deletedAt: new Date() })
          .where(and(eq(studentGroups.studentId, studentId), isNull(studentGroups.deletedAt), inArray(studentGroups.groupId, importedGroups)))
        for (const code of [r.turma, r.subturma].filter(Boolean)) {
          const gid = groupId.get(code as string)
          if (!gid) {
            console.warn(`Turma "${code}" não existe (aluno ${r.codigo}).`)
            continue
          }
          await tx.insert(studentGroups).values({ studentId, groupId: gid })
        }
      }
      console.log(`✔ ${rows.length} linhas: ${created} novos, ${updated} atualizados.`)
    })
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
