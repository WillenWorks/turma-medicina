import { randomUUID } from 'node:crypto'
import { addDays, APP_TIMEZONE, localToUtc } from '@turma/shared'
import { and, eq, isNull } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reviewMarks } from '../../src/db/schema'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

let aluno: UserRow
let classDate: string
let disciplineId: string
let now: Date

beforeAll(async () => {
  aluno = await makeUser(c, { groups: ['P1', 'A', 'A2'] })
  // Primeira aula com disciplina numa semana da grade semeada.
  const from = localToUtc('2026-12-07', '00:00', APP_TIMEZONE)
  const items = await c.agendaManager.agenda(aluno, from, new Date(from.getTime() + 7 * 86_400_000), undefined, 'mine')
  const aula = items.find((i) => i.source === 'slot' && i.disciplineId && i.sessionDate && i.status === 'normal')
  if (!aula?.disciplineId || !aula.sessionDate) throw new Error('grade semeada sem aulas nessa semana')
  classDate = aula.sessionDate
  disciplineId = aula.disciplineId
  now = localToUtc(addDays(classDate, 1), '12:00', APP_TIMEZONE) // dia seguinte: vence a revisão de 1 dia
})

describe('revisão espaçada', () => {
  it('no dia seguinte à aula sugere a revisão de 1 dia daquela disciplina', async () => {
    const { items } = await c.reviewManager.today(aluno, now)
    expect(items).toContainEqual(expect.objectContaining({ disciplineId, classDate, step: '1d', overdue: false }))
  })

  it('marcar tira da lista, marcar de novo não duplica, desmarcar devolve', async () => {
    const input = { disciplineId, classDate, step: '1d' as const, done: true }
    await c.reviewManager.mark(aluno, input, now)
    await c.reviewManager.mark(aluno, input, now)
    const rows = await c.db
      .select({ id: reviewMarks.id })
      .from(reviewMarks)
      .where(and(eq(reviewMarks.userId, aluno.id), eq(reviewMarks.disciplineId, disciplineId), isNull(reviewMarks.deletedAt)))
    expect(rows).toHaveLength(1)
    expect((await c.reviewManager.today(aluno, now)).items.some((i) => i.disciplineId === disciplineId && i.classDate === classDate && i.step === '1d')).toBe(false)
    await c.reviewManager.mark(aluno, { ...input, done: false }, now)
    expect((await c.reviewManager.today(aluno, now)).items).toContainEqual(expect.objectContaining({ disciplineId, classDate, step: '1d' }))
  })

  it('não aceita revisão de aula que a pessoa não teve nem de etapa que ainda não venceu', async () => {
    await expect(c.reviewManager.mark(aluno, { disciplineId: randomUUID(), classDate, step: '1d', done: true }, now)).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(c.reviewManager.mark(aluno, { disciplineId, classDate, step: '7d', done: true }, now)).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('quem desligou nas Configurações não recebe sugestões', async () => {
    const { preferences } = await c.preferencesManager.update(aluno, { study: { reviews: false, steps: ['1d', '7d', '30d'] } })
    expect(preferences.study.reviews).toBe(false)
    const fresh = await c.users.byId(aluno.id)
    if (!fresh) throw new Error('sumiu')
    expect((await c.reviewManager.today(fresh, now)).items).toEqual([])
  })
})
