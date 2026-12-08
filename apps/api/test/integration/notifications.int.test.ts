import { and, eq, inArray, isNull, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { notifications, users } from '../../src/db/schema'
import type { UserRow } from '../../src/repositories/types'
import { groupId, makeUser, quietly, testContainer, waitFor } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

const emailPrefs = (tarefas: string, provas = 'imediato') => ({
  notifications: {
    email: { provas, tarefas, aulas: 'imediato', avisos: 'imediato', grupos: 'desligado', lembretes: 'imediato' },
    push: { provas: true, tarefas: true, aulas: true, avisos: true, grupos: true, lembretes: true },
    quiet: { enabled: false, start: '22:00', end: '07:00' },
    reminders: { exam: ['1d'], task: ['1d'] },
    digest: { tomorrow: false, email: true, push: true },
  },
})

const rowsFor = (title: string, ids: string[]) =>
  c.db
    .select({ userId: notifications.userId, emailStatus: notifications.emailStatus, pushStatus: notifications.pushStatus, kind: notifications.kind })
    .from(notifications)
    .where(and(like(notifications.title, `%${title}%`), inArray(notifications.userId, ids)))

describe('avisos por pessoa (canais da spec 0013)', () => {
  let leader: UserRow
  let padrao: UserRow
  let naHora: UserRow
  let resumo: UserRow
  let outraTurma: UserRow

  beforeAll(async () => {
    leader = await makeUser(c, { role: 'lider', groups: ['P1', 'B', 'B1'] })
    padrao = await makeUser(c, { groups: ['P1', 'A', 'A2'] })
    naHora = await makeUser(c, { groups: ['P1', 'A', 'A2'], preferences: emailPrefs('imediato') })
    resumo = await makeUser(c, { groups: ['P1', 'A', 'A2'], preferences: emailPrefs('resumo') })
    outraTurma = await makeUser(c, { groups: ['P1', 'B', 'B2'] })
  })

  it('tarefa da A2 com e-mail: cada um recebe conforme a própria escolha; a B não recebe; o autor não recebe', async () => {
    const title = `Relatório ${Date.now()}`
    await quietly(() => c.taskManager.create(leader, { title, groupId: undefined, notify: true, sendEmail: true, dueAt: null }))
    // sem turma = turma toda; refaz com a A2 para testar o recorte
    const a2 = await groupId(c, 'A2')
    const t2 = `${title} A2`
    await quietly(() => c.taskManager.create(leader, { title: t2, groupId: a2, notify: true, sendEmail: true, dueAt: null }))
    const ids = [leader.id, padrao.id, naHora.id, resumo.id, outraTurma.id]
    const rows = await waitFor(() => rowsFor(t2, ids), (r) => r.length >= 3)
    const byUser = new Map(rows.map((r) => [r.userId, r]))
    expect(byUser.has(leader.id)).toBe(false)
    expect(byUser.has(outraTurma.id)).toBe(false)
    expect(byUser.get(padrao.id)?.emailStatus).toBe('skipped') // padrão: tarefas sem e-mail
    expect(byUser.get(naHora.id)?.emailStatus).toBe('pending')
    expect(byUser.get(resumo.id)?.emailStatus).toBe('digest')
    // Sem chaves VAPID no teste: push desligado para todos.
    expect(rows.every((r) => r.pushStatus === 'skipped')).toBe(true)
  })

  it('sem "Enviar por e-mail" ninguém recebe e-mail, mesmo quem pediu "na hora"', async () => {
    const a2 = await groupId(c, 'A2')
    const title = `Sem email ${Date.now()}`
    await quietly(() => c.taskManager.create(leader, { title, groupId: a2, notify: true, sendEmail: false, dueAt: null }))
    const rows = await waitFor(() => rowsFor(title, [naHora.id, resumo.id]), (r) => r.length >= 2)
    expect(rows.map((r) => r.emailStatus)).toEqual(['skipped', 'skipped'])
  })

  it('lembrete de prova sai uma vez só por pessoa, mesmo rodando o processo duas vezes', async () => {
    const a2 = await groupId(c, 'A2')
    const now = new Date('2026-12-14T15:00:00Z') // seg 12:00
    const title = `Prova lembrete ${Date.now()}`
    await quietly(() => c.eventManager.create(leader, { type: 'prova', title, startsAt: '2026-12-15T11:00:00Z', groupId: a2, allDay: false, visibility: 'turma', notify: false, sendEmail: false }))
    await quietly(() => c.notificationManager.runReminders(now))
    await quietly(() => c.notificationManager.runReminders(now))
    const rows = await rowsFor(title, [padrao.id, naHora.id, outraTurma.id])
    const reminders = rows.filter((r) => r.kind === 'reminder_event')
    expect(reminders.map((r) => r.userId).sort()).toEqual([padrao.id, naHora.id].sort())
  })

  it('resumo das 20:00 leva os avisos "no resumo" e sai uma vez por dia', async () => {
    await c.db.update(users).set({ lastDigestOn: null }).where(eq(users.id, resumo.id))
    const at = new Date('2026-12-14T23:05:00Z') // 20:05 em Brasília
    const first = await quietly(() => c.digestManager.run(at))
    expect(first).toBeGreaterThanOrEqual(1)
    const held = await c.db
      .select({ s: notifications.emailStatus })
      .from(notifications)
      .where(and(eq(notifications.userId, resumo.id), eq(notifications.emailStatus, 'digest'), isNull(notifications.deletedAt)))
    expect(held).toEqual([])
    const [u] = await c.db.select({ d: users.lastDigestOn }).from(users).where(eq(users.id, resumo.id))
    expect(u?.d).toBe('2026-12-14')
    expect(await quietly(() => c.digestManager.run(new Date('2026-12-14T23:50:00Z')))).toBe(0)
  })
})
