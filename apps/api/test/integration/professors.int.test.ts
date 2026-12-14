import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { disciplines } from '../../src/db/schema'
import { DefaultCatalogRepository } from '../../src/repositories/catalog-repository'
import type { UserRow } from '../../src/repositories/types'
import { groupId, makeUser, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())
const catalog = new DefaultCatalogRepository(c.db)

let leader: UserRow
beforeAll(async () => {
  leader = await makeUser(c, { role: 'lider' })
})

async function disciplineId(code: string) {
  const [d] = await c.db.select({ id: disciplines.id }).from(disciplines).where(eq(disciplines.code, code))
  if (!d) throw new Error(`disciplina ${code} não existe no seed`)
  return d.id
}

describe('professores (spec 0021)', () => {
  it('a lista vem com as disciplinas do seed e sem contatos', async () => {
    const list = await c.professorManager.list()
    const susan = list.find((p) => p.name === 'Susan Bezerra Chaves Carsten')
    expect(susan).toMatchObject({ emails: [], whatsapp: null, title: 'professor' })
    expect(susan?.disciplines.map((d) => d.shortName)).toEqual(['Anatomia'])
    const daniela = list.find((p) => p.name === 'Daniela Rosa de Oliveira')
    expect(daniela?.disciplines.map((d) => d.groupCode).sort()).toEqual(['A1', 'B1'])
  })

  it('edita contatos (dois e-mails, WhatsApp) e o tratamento', async () => {
    const susan = (await c.professorManager.list()).find((p) => p.name === 'Susan Bezerra Chaves Carsten')!
    await c.professorManager.update(leader, susan.id, {
      name: susan.name,
      title: 'professora',
      emails: ['prof.susan.carsten@unifacvest.edu.br', 'outro@unifacvest.edu.br'],
      whatsapp: '5549999991234',
    })
    const after = (await c.professorManager.list()).find((p) => p.id === susan.id)
    expect(after).toMatchObject({ title: 'professora', emails: ['prof.susan.carsten@unifacvest.edu.br', 'outro@unifacvest.edu.br'], whatsapp: '5549999991234' })
  })

  it('vincula a várias disciplinas (com e sem turma) e o vínculo aparece na disciplina', async () => {
    const { id } = await c.professorManager.create(leader, { name: 'Professor Novo de Teste', title: 'professor', emails: [], whatsapp: null })
    const anatomia = await disciplineId('EN15')
    const histo = await disciplineId('N40206')
    const a = await groupId(c, 'A')
    await c.professorManager.setDisciplines(leader, id, { links: [{ disciplineId: anatomia }, { disciplineId: histo, groupId: a }, { disciplineId: anatomia, groupId: null }] })
    let me = (await c.professorManager.list()).find((p) => p.id === id)!
    expect(me.disciplines.map((d) => `${d.shortName}:${d.groupCode ?? '-'}`).sort()).toEqual(['Anatomia:-', 'Histologia:A'])
    const detail = await catalog.disciplineDetail(anatomia)
    expect(detail?.professors.map((p) => p.id)).toContain(id)

    await c.professorManager.setDisciplines(leader, id, { links: [{ disciplineId: histo, groupId: a }] })
    me = (await c.professorManager.list()).find((p) => p.id === id)!
    expect(me.disciplines.map((d) => d.shortName)).toEqual(['Histologia'])
  })

  it('não aceita nome repetido (sem diferenciar acento/maiúscula) nem disciplina inexistente', async () => {
    await expect(c.professorManager.create(leader, { name: 'SUSAN BEZERRA CHAVES CARSTEN', title: 'professor', emails: [], whatsapp: null })).rejects.toMatchObject({ code: 'CONFLICT' })
    const susan = (await c.professorManager.list()).find((p) => p.name === 'Susan Bezerra Chaves Carsten')!
    await expect(c.professorManager.setDisciplines(leader, susan.id, { links: [{ disciplineId: '00000000-0000-4000-8000-000000000000' }] })).rejects.toMatchObject({
      code: 'VALIDATION',
    })
  })

  it('apagar tira o professor da lista e das disciplinas', async () => {
    const { id } = await c.professorManager.create(leader, { name: 'Professor Para Apagar', title: 'professor', emails: [], whatsapp: null })
    const anatomia = await disciplineId('EN15')
    await c.professorManager.setDisciplines(leader, id, { links: [{ disciplineId: anatomia }] })
    await c.professorManager.delete(leader, id)
    expect((await c.professorManager.list()).some((p) => p.id === id)).toBe(false)
    expect((await catalog.disciplineDetail(anatomia))?.professors.map((p) => p.id)).not.toContain(id)
  })
})
