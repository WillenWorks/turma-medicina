// Libera o acesso de alunos já no relatório: cria (ou reaproveita) a conta pelo e-mail, vincula à matrícula e define
// uma senha provisória. Uso na VPS: ação "liberar-acessos" do workflow de manutenção (segredo ACESSOS_CSV).
// Colunas: email,codigo,senha — dado pessoal, nunca versionar o CSV.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { loadConfig } from '../config'
import { createDb } from '../db/client'
import { accessRequests, students, userPasswords, users } from '../db/schema'
import { hashPassword } from '../lib/password-hash'

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim().toLowerCase())
  return lines.map((line) => {
    const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
  })
}

async function main() {
  const file = process.argv[2]
  if (!file) {
    throw new Error('uso: grant-access.js caminho.csv')
  }
  const rows = parseCsv(await readFile(resolve(file), 'utf8'))
  const config = loadConfig()
  const domain = config.ALLOWED_EMAIL_DOMAIN.toLowerCase()
  const { db, pool } = createDb(config.DATABASE_URL, config.DATABASE_SSL)
  let ok = 0
  let failed = 0
  try {
    for (const r of rows) {
      const email = (r.email ?? '').toLowerCase()
      const codigo = r.codigo ?? ''
      const senha = r.senha ?? ''
      // O log do Actions é visto por quem tem acesso ao repositório: só a matrícula aparece.
      const fail = (msg: string) => {
        console.error(`✘ matrícula ${codigo || '(vazia)'}: ${msg}`)
        failed++
      }
      if (!email || !codigo || !senha) {
        fail('linha sem email, codigo ou senha')
        continue
      }
      if (email.split('@')[1] !== domain) {
        fail(`e-mail fora do domínio @${domain}`)
        continue
      }
      const hash = await hashPassword(senha)
      const result = await db.transaction(async (tx) => {
        const [student] = await tx.select().from(students).where(and(eq(students.codigo, codigo), isNull(students.deletedAt)))
        if (!student) {
          return 'matrícula não está no relatório (importe antes)'
        }
        const [existing] = await tx.select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt)))
        if (existing?.studentId && existing.studentId !== student.id) {
          return 'este e-mail já está vinculado a outra matrícula'
        }
        if (student.linkedUserId && student.linkedUserId !== existing?.id) {
          return 'matrícula já vinculada a outra conta (resolva em Admin › Pedidos)'
        }
        const role = student.grantedRole ?? 'aluno'
        const user = existing
          ? (
              await tx
                .update(users)
                .set({ studentId: student.id, ...(existing.role === 'aluno' && student.grantedRole ? { role } : {}) })
                .where(eq(users.id, existing.id))
                .returning()
            )[0]
          : (await tx.insert(users).values({ email, name: student.nome, role, studentId: student.id }).returning())[0]
        if (!user) {
          return 'conta não salva'
        }
        const now = new Date()
        await tx.update(students).set({ linkedUserId: user.id, linkedAt: student.linkedAt ?? now }).where(eq(students.id, student.id))
        await tx
          .insert(userPasswords)
          .values({ userId: user.id, passwordHash: hash, changedAt: now })
          .onConflictDoUpdate({
            target: userPasswords.userId,
            targetWhere: isNull(userPasswords.deletedAt),
            set: { passwordHash: hash, changedAt: now },
          })
        await tx
          .update(accessRequests)
          .set({ status: 'approved', reviewedAt: now })
          .where(and(eq(accessRequests.userId, user.id), eq(accessRequests.status, 'pending')))
        return existing ? 'conta existente vinculada, senha definida' : 'conta criada, senha definida'
      })
      if (result.startsWith('conta ')) {
        console.log(`✔ matrícula ${codigo}: ${result}`)
        ok++
      } else {
        fail(result)
      }
    }
    console.log(`✔ ${ok} acessos liberados, ${failed} com problema.`)
  } finally {
    await pool.end()
  }
  if (failed > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
