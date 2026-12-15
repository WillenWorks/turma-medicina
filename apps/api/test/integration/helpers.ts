import { and, eq, inArray, isNull } from 'drizzle-orm'
import { inject } from 'vitest'
import { loadConfig } from '../../src/config'
import { createContainer, type Container } from '../../src/container'
import { TURMA_1_ID } from '../../src/lib/tenant-rules'
import { classGroups, studentGroups, students, users } from '../../src/db/schema'
import type { UserRow } from '../../src/repositories/types'
import type { Role } from '@turma/shared'

/**
 * Container da API ligado ao banco de teste, sem e-mail real nem push (chaves vazias no config do Vitest).
 * Roda com o isolamento por turma ligado (papel turma_rls), na turma 1 quando não há contexto (spec 0022).
 */
export function testContainer(): Container {
  const c = createContainer({ ...loadConfig(), DATABASE_URL: inject('databaseUrl'), DATABASE_SSL: false })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  return c
}

let seq = 0

/** Aluno (ou líder/admin) com matrícula nas turmas dadas; devolve a linha de usuário pronta para os managers. */
export async function makeUser(
  c: Container,
  opts: { role?: Role; groups?: string[]; preferences?: Record<string, unknown>; name?: string } = {},
): Promise<UserRow> {
  const n = ++seq
  const tag = `${Date.now().toString(36)}${n}`
  const db = c.db
  const name = opts.name ?? `Pessoa Teste ${tag}`
  const [student] = await db
    .insert(students)
    .values({ codigo: `T${tag}`, nome: name.toUpperCase(), nomeNormalizado: name.toLowerCase() })
    .returning({ id: students.id })
  if (!student) throw new Error('aluno não criado')
  const codes = opts.groups ?? ['P1', 'A', 'A2']
  const groupRows = await db
    .select({ id: classGroups.id })
    .from(classGroups)
    .where(and(inArray(classGroups.code, codes), isNull(classGroups.deletedAt)))
  if (groupRows.length) {
    await db.insert(studentGroups).values(groupRows.map((g) => ({ studentId: student.id, groupId: g.id })))
  }
  const [user] = await db
    .insert(users)
    .values({ email: `teste.${tag}@unifacvest.edu.br`, name, role: opts.role ?? 'aluno', studentId: student.id, preferences: opts.preferences ?? {} })
    .returning({ id: users.id })
  if (!user) throw new Error('usuário não criado')
  const row = await c.users.byId(user.id)
  if (!row) throw new Error('usuário não lido')
  return row
}

export async function groupId(c: Container, code: string): Promise<string> {
  const [row] = await c.db.select({ id: classGroups.id }).from(classGroups).where(eq(classGroups.code, code))
  if (!row) throw new Error(`turma ${code} não existe no seed`)
  return row.id
}

/** Silencia o console durante fn (o mailer de desenvolvimento imprime cada e-mail). */
export async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const log = console.log
  console.log = () => undefined
  try {
    return await fn()
  } finally {
    console.log = log
  }
}

/** Espera uma condição assíncrona (avisos são gerados em segundo plano depois da resposta). */
export async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, timeoutMs = 5000): Promise<T> {
  const start = Date.now()
  for (;;) {
    const v = await fn()
    if (ok(v) || Date.now() - start > timeoutMs) return v
    await new Promise((r) => setTimeout(r, 50))
  }
}
