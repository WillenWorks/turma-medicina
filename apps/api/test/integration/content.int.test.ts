import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeLog, tasks } from '../../src/db/schema'
import { DefaultPushRepository } from '../../src/repositories/push-repository'
import type { UserRow } from '../../src/repositories/types'
import { groupId, makeUser, quietly, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

let leader: UserRow
let aluno: UserRow
let alunoB: UserRow
beforeAll(async () => {
  leader = await makeUser(c, { role: 'lider' })
  aluno = await makeUser(c, { groups: ['P1', 'A', 'A1'] })
  alunoB = await makeUser(c, { groups: ['P1', 'B', 'B1'] })
})

describe('tarefas', () => {
  it('concluir é por pessoa e some/volta da lista de pendentes', async () => {
    const a1 = await groupId(c, 'A1')
    const { id } = await quietly(() => c.taskManager.create(leader, { title: 'Ler capítulo 3', groupId: a1, dueAt: '2026-12-20T23:59:00-03:00' }))
    const pend = async (u: UserRow) => (await c.taskManager.list(u, { filter: 'pendentes', scope: 'mine', offset: 0, limit: 100 })).items.map((t) => t.id)
    expect(await pend(aluno)).toContain(id)
    await c.taskManager.setDone(aluno, id, true)
    expect(await pend(aluno)).not.toContain(id)
    await c.taskManager.setDone(aluno, id, false)
    expect(await pend(aluno)).toContain(id)
  })

  it('aluno de outra turma não marca tarefa que não é dele', async () => {
    const a1 = await groupId(c, 'A1')
    const { id } = await quietly(() => c.taskManager.create(leader, { title: 'Só da A1', groupId: a1 }))
    await expect(c.taskManager.setDone(alunoB, id, true)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('apagar e desfazer; depois de 10 minutos não dá mais; o histórico registra', async () => {
    const { id } = await quietly(() => c.taskManager.create(leader, { title: 'Apagar e voltar' }))
    await c.taskManager.delete(leader, id)
    expect(await c.taskManager.restore(leader, id)).toEqual({ restored: true })
    await c.taskManager.delete(leader, id)
    await c.db.update(tasks).set({ deletedAt: sql`now() - interval '11 minutes'` }).where(eq(tasks.id, id))
    await expect(c.taskManager.restore(leader, id)).rejects.toThrow('10 minutos')
    const actions = (await c.db.select({ a: changeLog.action }).from(changeLog).where(eq(changeLog.entityId, id))).map((r) => r.a)
    expect(actions).toEqual(expect.arrayContaining(['created', 'deleted', 'restored']))
  })
})

describe('aparelhos de push', () => {
  const repo = new DefaultPushRepository(c.db)
  const device = { endpoint: `https://push.exemplo/${Date.now()}`, p256dh: 'p', auth: 'a', deviceName: 'Android · Chrome' }

  it('o mesmo aparelho trocando de conta passa para a pessoa nova (sem duplicar)', async () => {
    const first = await repo.upsert({ ...device, userId: aluno.id })
    const second = await repo.upsert({ ...device, userId: alunoB.id })
    expect((await repo.byUser(aluno.id)).map((d) => d.id)).not.toContain(first)
    expect((await repo.byUser(alunoB.id)).map((d) => d.id)).toEqual([second])
  })

  it('ninguém remove o aparelho de outra pessoa; falhas são contadas', async () => {
    const [d] = await repo.byUser(alunoB.id)
    if (!d) throw new Error('sem aparelho')
    expect(await repo.removeOwned(aluno.id, d.id)).toBe(false)
    expect(await repo.markFailure(d.id)).toBe(1)
    expect(await repo.markFailure(d.id)).toBe(2)
    expect(await repo.removeOwned(alunoB.id, d.id)).toBe(true)
    expect(await repo.byUser(alunoB.id)).toEqual([])
  })
})

describe('busca', () => {
  it('ignora acentos e maiúsculas (unaccent)', async () => {
    const r = await c.searchManager.search(aluno, 'INTRODUCAO a medicina')
    expect(r.disciplines.map((d) => d.shortName)).toContain('Intro. Medicina')
  })

  it('preferências gravam só o que veio e guardam o resto', async () => {
    await c.preferencesManager.update(aluno, { theme: 'escuro' })
    const { preferences } = await c.preferencesManager.update(aluno, { textSize: 'grande' })
    expect(preferences.theme).toBe('escuro')
    expect(preferences.textSize).toBe('grande')
    expect(preferences.notifications.quiet.start).toBe('22:00')
  })
})
