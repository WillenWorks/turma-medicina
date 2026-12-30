import { addDays, isoWeekday, localToUtc } from '@turma/shared'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { notifications, scheduleSlots } from '../../src/db/schema'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

const TZ = 'America/Sao_Paulo'
const LAB = ['roupa_branca', 'touca', 'mascara'] as const

describe('roupa branca, touca e máscara (spec 0033)', () => {
  let lider: UserRow
  let aluno: UserRow
  let slot: typeof scheduleSlots.$inferSelect
  let day1: string
  let day2: string

  const agendaOf = async (date: string) => {
    const items = await c.agendaManager.agenda(aluno, localToUtc(date, '00:00', TZ), localToUtc(addDays(date, 1), '00:00', TZ))
    return items.find((i) => i.slotId === slot.id && i.sessionDate === date)
  }
  const detail = (date: string) => c.sessionManager.detail(aluno, slot.id, date)

  beforeAll(async () => {
    lider = await makeUser(c, { role: 'lider', groups: ['P1', 'A', 'A1'] })
    aluno = await makeUser(c, { groups: ['P1', 'A', 'A2'] })
    // Aula encerrada no passado, como a grade que terminou em 18/12/2026.
    const [base] = await c.db.select().from(scheduleSlots).limit(1)
    if (!base) throw new Error('grade vazia')
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = base
    const [row] = await c.db.insert(scheduleSlots).values({ ...rest, groupId: null, validFrom: '2025-03-03', validUntil: '2025-03-31' }).returning()
    if (!row) throw new Error('aula não criada')
    slot = row
    day1 = addDays('2025-03-03', (slot.weekday - isoWeekday('2025-03-03') + 7) % 7)
    day2 = addDays(day1, 7)
  })

  it('começa como "não informado"', async () => {
    expect(await detail(day1)).toMatchObject({ wearItems: null, wearItemsOverridden: false })
  })

  it('todas as semanas: vale em aula encerrada, sem dividir a linha', async () => {
    await c.sessionManager.setWearItems(lider, { slotId: slot.id, date: day1, wearItems: [...LAB], scope: 'slot' })
    expect((await agendaOf(day1))?.wearItems).toEqual(LAB)
    expect((await agendaOf(day2))?.wearItems).toEqual(LAB)
    const [row] = await c.db.select().from(scheduleSlots).where(eq(scheduleSlots.id, slot.id))
    expect(row).toMatchObject({ validFrom: '2025-03-03', validUntil: '2025-03-31' })
  })

  it('só um dia: a aula teórica não pede nada e as outras seguem a grade', async () => {
    await c.sessionManager.setWearItems(lider, { slotId: slot.id, date: day2, wearItems: [], scope: 'session' })
    expect(await detail(day2)).toMatchObject({ wearItems: [], wearItemsOverridden: true })
    expect((await agendaOf(day2))?.wearItems).toEqual([])
    expect((await agendaOf(day1))?.wearItems).toEqual(LAB)
  })

  it('mudar a grade mantém o dia ajustado; "todas as semanas" a partir desse dia desfaz o ajuste', async () => {
    await c.scheduleManager.setWearItems(slot.id, ['touca'])
    expect((await detail(day1)).wearItems).toEqual(['touca'])
    expect((await detail(day2)).wearItems).toEqual([])
    await c.sessionManager.setWearItems(lider, { slotId: slot.id, date: day2, wearItems: ['mascara'], scope: 'slot' })
    expect(await detail(day2)).toMatchObject({ wearItems: ['mascara'], wearItemsOverridden: false })
  })

  it('dia ou aula que não existe: recusa', async () => {
    await expect(c.sessionManager.setWearItems(lider, { slotId: slot.id, date: addDays(day1, 1), wearItems: [], scope: 'slot' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(c.scheduleManager.setWearItems('3f0e8a52-7c1b-4d53-9a53-0c6f3f1f8f11', [])).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('editar a grade "desta data em diante" leva os itens para a linha nova', async () => {
    const input = { disciplineId: slot.disciplineId, groupId: null, professorId: null, roomName: 'Lab', kind: 'pratica' as const, weekday: slot.weekday, startTime: '08:00', endTime: '09:00', notes: null }
    const { id } = await c.scheduleManager.updateSlot(slot.id, { ...input, effectiveFrom: '2025-03-20' })
    expect(id).not.toBe(slot.id)
    const [row] = await c.db.select().from(scheduleSlots).where(eq(scheduleSlots.id, id))
    expect(row?.wearItems).toEqual(['mascara'])
  })

  it('evento (aula extra): grava, edita e não mexe quando o campo não vem', async () => {
    const base = { type: 'aula_extra' as const, title: 'Anatomia no laboratório', startsAt: '2025-03-10T12:00:00Z', allDay: false, notify: false }
    const { id } = await c.eventManager.create(lider, { ...base, visibility: 'turma', wearItems: [...LAB] })
    await c.eventManager.update(lider, id, { ...base, title: 'Anatomia no lab' })
    const day = await c.agendaManager.agenda(aluno, new Date('2025-03-10T03:00:00Z'), new Date('2025-03-11T03:00:00Z'))
    expect(day.find((i) => i.id === id)).toMatchObject({ title: 'Anatomia no lab', wearItems: LAB })
    await c.eventManager.update(lider, id, { ...base, wearItems: null })
    const after = await c.agendaManager.agenda(aluno, new Date('2025-03-10T03:00:00Z'), new Date('2025-03-11T03:00:00Z'))
    expect(after.find((i) => i.id === id)?.wearItems).toBeNull()
  })

  it('nada disso gera aviso', async () => {
    expect(await c.db.select().from(notifications).where(inArray(notifications.userId, [lider.id, aluno.id]))).toEqual([])
  })
})
