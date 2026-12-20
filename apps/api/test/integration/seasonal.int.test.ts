import { and, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { announcements, notifications } from '../../src/db/schema'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, quietly, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

describe('datas especiais (spec 0032)', () => {
  let admin: UserRow
  let aluna: UserRow
  let alunoB: UserRow

  beforeAll(async () => {
    admin = await makeUser(c, { role: 'admin', groups: ['P1', 'A', 'A1'] })
    aluna = await makeUser(c, { groups: ['P1', 'A', 'A2'] })
    alunoB = await makeUser(c, { groups: ['P1', 'B', 'B2'] })
  })

  it('tema: desligado por padrão, o admin liga e desliga', async () => {
    expect((await c.seasonalManager.settings()).seasonalTheme).toBe('off')
    await c.seasonalManager.saveSettings(admin, { seasonalTheme: 'natal' })
    expect((await c.seasonalManager.settings()).seasonalTheme).toBe('natal')
    await c.seasonalManager.saveSettings(admin, { seasonalTheme: 'off' })
    expect((await c.seasonalManager.settings()).seasonalTheme).toBe('off')
  })

  it('mensagem sai no horário, uma vez só, para a turma toda, e abre como janela', async () => {
    const now = new Date()
    const at = new Date(now.getTime() + 3_600_000)
    const title = `Feliz Natal ${Date.now()}`
    const { id } = await c.seasonalManager.create(admin, { title, body: 'Boas festas!', publishAt: at.toISOString(), showModal: true, sendEmail: false }, now)

    expect(await c.seasonalManager.publishDue(now)).toBe(0)
    expect((await c.seasonalManager.current(now)).map((m) => m.id)).not.toContain(id)

    const later = new Date(at.getTime() + 1000)
    const [first, second] = await quietly(() => Promise.all([c.seasonalManager.publishDue(later), c.seasonalManager.publishDue(later)]))
    expect(first + second).toBeGreaterThanOrEqual(1)
    expect(await quietly(() => c.seasonalManager.publishDue(later))).toBe(0)

    const ann = await c.db.select().from(announcements).where(eq(announcements.title, title))
    expect(ann).toHaveLength(1)
    const rows = await c.db
      .select({ userId: notifications.userId, kind: notifications.kind })
      .from(notifications)
      .where(and(eq(notifications.title, title), inArray(notifications.userId, [admin.id, aluna.id, alunoB.id])))
    expect(rows.map((r) => r.userId).sort()).toEqual([admin.id, aluna.id, alunoB.id].sort())
    expect(rows.every((r) => r.kind === 'announcement')).toBe(true)

    const current = await c.seasonalManager.current(later)
    expect(current.find((m) => m.id === id)?.publishedAt).not.toBeNull()

    await expect(c.seasonalManager.update(id, { title, body: 'x', publishAt: new Date(later.getTime() + 3_600_000).toISOString(), showModal: true, sendEmail: false }, later)).rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(c.seasonalManager.remove(id)).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('não programa no passado; cancelada não sai', async () => {
    const now = new Date()
    await expect(
      c.seasonalManager.create(admin, { title: 'x', body: 'y', publishAt: new Date(now.getTime() - 3_600_000).toISOString(), showModal: true, sendEmail: false }, now),
    ).rejects.toMatchObject({ code: 'VALIDATION' })

    const title = `Cancelada ${Date.now()}`
    const at = new Date(now.getTime() + 60_000)
    const { id } = await c.seasonalManager.create(admin, { title, body: 'y', publishAt: at.toISOString(), showModal: true, sendEmail: false }, now)
    await c.seasonalManager.remove(id)
    await c.seasonalManager.publishDue(new Date(at.getTime() + 1000))
    expect(await c.db.select().from(announcements).where(eq(announcements.title, title))).toHaveLength(0)
    expect((await c.seasonalManager.list()).map((m) => m.id)).not.toContain(id)
  })
})
