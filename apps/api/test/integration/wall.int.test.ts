import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { notifications, studentGroups, studyGroups, wallPosts } from '../../src/db/schema'
import { TERMS_VERSION } from '../../src/managers/wall-manager'
import type { UserRow } from '../../src/repositories/types'
import { groupId, makeUser, quietly, testContainer, waitFor } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

let ana: UserRow
let bia: UserRow
let caio: UserRow
let lider: UserRow
let a2: string
const wall = (id: string) => `g:${id}`

const notesOf = (user: UserRow, kind: string) =>
  c.db
    .select({ title: notifications.title, body: notifications.body })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.kind, kind)))

beforeAll(async () => {
  ana = await makeUser(c, { groups: ['P1', 'A', 'A2'], name: 'Ana Mural' })
  bia = await makeUser(c, { groups: ['P1', 'A', 'A2'], name: 'Bia Mural' })
  caio = await makeUser(c, { groups: ['P1', 'B', 'B1'], name: 'Caio Mural' })
  lider = await makeUser(c, { role: 'lider', groups: ['P1', 'B', 'B2'], name: 'Lider Mural' })
  a2 = await groupId(c, 'A2')
  for (const u of [ana, bia, caio, lider]) await c.wallManager.acceptTerms(u, TERMS_VERSION)
})

describe('participação', () => {
  it('cada aluno vê só os murais da própria turma e subturma (o período não tem mural)', async () => {
    const { spaces } = await c.wallManager.spaces(ana)
    const names = spaces.map((s) => s.name)
    expect(spaces.every((s) => s.kind === 'turma' || s.kind === 'subturma' || s.kind === 'estudo')).toBe(true)
    expect(names).toEqual(expect.arrayContaining(['Turma A', 'Subturma A2']))
    expect(names).not.toContain('Turma B')
  })

  it('quem não é membro não lê, não posta e não assina o tempo real — nem a liderança', async () => {
    await expect(c.wallManager.wall(caio, wall(a2))).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(c.wallManager.wall(lider, wall(a2))).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(c.wallManager.createPost(caio, { space: wall(a2), body: 'oi' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(c.wallManager.subscribe(caio, wall(a2), () => undefined)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('sem aceitar o termo não entra no mural', async () => {
    const novo = await makeUser(c, { groups: ['P1', 'A', 'A2'] })
    expect((await c.wallManager.spaces(novo)).acceptedTerms).toBe(false)
    await expect(c.wallManager.wall(novo, wall(a2))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await c.wallManager.acceptTerms(novo, TERMS_VERSION)
    await expect(c.wallManager.wall(novo, wall(a2))).resolves.toBeTruthy()
  })
})

describe('postagens', () => {
  it('postar avisa os membros sem levar o texto; silenciar corta o aviso; resposta avisa o autor', async () => {
    await c.wallManager.setMuted(bia, wall(a2), true)
    const { id } = await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'Resumo da tutoria em anexo no Drive' }))
    const { posts } = await c.wallManager.wall(bia, wall(a2))
    expect(posts.find((p) => p.id === id)?.body).toContain('Resumo da tutoria')
    expect(await notesOf(bia, 'wall_post')).toEqual([])

    await c.wallManager.setMuted(bia, wall(a2), false)
    await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'Segunda postagem' }))
    const notes = await waitFor(() => notesOf(bia, 'wall_post'), (n) => n.length > 0)
    expect(notes[0]?.title).toContain('Ana postou no mural de Subturma A2')
    expect(JSON.stringify(notes)).not.toContain('Segunda postagem')

    await quietly(() => c.wallManager.createPost(bia, { space: wall(a2), body: 'Valeu!', parentId: id }))
    expect((await waitFor(() => notesOf(ana, 'wall_reply'), (n) => n.length > 0))[0]?.title).toContain('Bia respondeu')
    const again = await c.wallManager.wall(ana, wall(a2))
    expect(again.posts.find((p) => p.id === id)?.replies.map((r) => r.body)).toEqual(['Valeu!'])
  })

  it('só o autor edita e apaga; apagar leva as respostas junto', async () => {
    const { id } = await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'Vou apagar' }))
    await quietly(() => c.wallManager.createPost(bia, { space: wall(a2), body: 'resposta', parentId: id }))
    await expect(c.wallManager.updatePost(bia, id, 'hackeado')).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(c.wallManager.deletePost(bia, id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await c.wallManager.updatePost(ana, id, 'Vou apagar (editado)')
    await c.wallManager.deletePost(ana, id)
    const left = await c.db.select({ id: wallPosts.id }).from(wallPosts).where(and(eq(wallPosts.parentId, id), sql`${wallPosts.deletedAt} IS NULL`))
    expect(left).toEqual([])
  })

  it('no máximo 3 fixadas', async () => {
    const ids: string[] = []
    for (let i = 0; i < 4; i++) ids.push((await quietly(() => c.wallManager.createPost(bia, { space: wall(a2), body: `fixar ${i}` }))).id)
    for (const id of ids.slice(0, 3)) await c.wallManager.pin(ana, id, true)
    await expect(c.wallManager.pin(ana, ids[3] ?? '', true)).rejects.toMatchObject({ code: 'CONFLICT' })
    const { posts } = await c.wallManager.wall(ana, wall(a2))
    expect(posts.slice(0, 3).every((p) => p.pinned)).toBe(true)
    for (const id of ids.slice(0, 3)) await c.wallManager.pin(ana, id, false)
  })
})

describe('denúncia e moderação', () => {
  it('denunciada fica oculta para todos (menos a autora); a liderança vê só o item e decide', async () => {
    const { id } = await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'Paciente Fulano do leito 3' }))
    await quietly(() => c.wallManager.report(bia, id, { reason: 'paciente' }))

    expect((await c.wallManager.wall(bia, wall(a2))).posts.find((p) => p.id === id)).toMatchObject({ hidden: true, body: null, reportedByMe: true })
    expect((await c.wallManager.wall(ana, wall(a2))).posts.find((p) => p.id === id)).toMatchObject({ hidden: true, body: 'Paciente Fulano do leito 3' })
    expect((await waitFor(() => notesOf(ana, 'wall_moderation'), (n) => n.length > 0))[0]?.title).toContain('ocultada para revisão')

    await expect(c.wallManager.reports(bia)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const queue = await c.wallManager.reports(lider)
    const item = queue.find((r) => r.postId === id)
    expect(item).toMatchObject({ body: 'Paciente Fulano do leito 3', reason: 'paciente', spaceName: 'Subturma A2' })

    await quietly(() => c.wallManager.resolveReport(lider, item?.id ?? '', 'remover'))
    expect((await c.wallManager.wall(ana, wall(a2))).posts.find((p) => p.id === id)).toBeUndefined()
    expect((await c.wallManager.reports(lider)).find((r) => r.postId === id)).toBeUndefined()
  })

  it('não dá para denunciar a própria postagem', async () => {
    const { id } = await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'minha' }))
    await expect(c.wallManager.report(ana, id, { reason: 'outro' })).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})

describe('grupos de estudo', () => {
  it('qualquer aluno cria e adiciona colegas; quem é de fora não entra; encerrado vira só leitura', async () => {
    if (!bia.studentId || !caio.studentId) throw new Error('sem matrícula')
    const { space } = await quietly(() => c.wallManager.createStudyGroup(ana, { name: 'PBL caso 4', endsOn: null, studentIds: [bia.studentId ?? ''] }))
    const id = space.slice(2)
    expect((await waitFor(() => notesOf(bia, 'wall_group'), (n) => n.length > 0))[0]?.title).toContain('adicionou você ao grupo PBL caso 4')
    await expect(c.wallManager.wall(caio, space)).rejects.toMatchObject({ code: 'NOT_FOUND' })

    await quietly(() => c.wallManager.addStudyGroupMembers(bia, id, [caio.studentId ?? '']))
    expect((await c.wallManager.wall(caio, space)).members).toHaveLength(3)

    await c.wallManager.leaveStudyGroup(caio, id)
    await expect(c.wallManager.wall(caio, space)).rejects.toMatchObject({ code: 'NOT_FOUND' })

    await c.wallManager.closeStudyGroup(ana, id)
    const closed = await c.wallManager.wall(bia, space)
    expect(closed.readOnly).toBe(true)
    await expect(c.wallManager.createPost(bia, { space, body: 'depois do fim' })).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('rotina: exclui de vez o apagado há 30 dias e o grupo encerrado há 6 meses; avisa antes do fim por inatividade', async () => {
    const { id: gone } = await quietly(() => c.wallManager.createPost(ana, { space: wall(a2), body: 'apagada antiga' }))
    await c.wallManager.deletePost(ana, gone)
    await c.db.update(wallPosts).set({ deletedAt: sql`now() - interval '31 days'` }).where(eq(wallPosts.id, gone))

    const { space: oldSpace } = await quietly(() => c.wallManager.createStudyGroup(ana, { name: 'Grupo antigo', endsOn: null, studentIds: [] }))
    const oldId = oldSpace.slice(2)
    await quietly(() => c.wallManager.createPost(ana, { space: oldSpace, body: 'conversa antiga' }))
    await c.db.update(studyGroups).set({ closedAt: sql`now() - interval '200 days'` }).where(eq(studyGroups.id, oldId))

    const { space: idleSpace } = await quietly(() => c.wallManager.createStudyGroup(ana, { name: 'Grupo parado', endsOn: null, studentIds: [] }))
    const idleId = idleSpace.slice(2)
    await c.db.update(studyGroups).set({ createdAt: sql`now() - interval '55 days'` }).where(eq(studyGroups.id, idleId))

    await quietly(() => c.wallManager.runMaintenance())
    expect(await c.db.select().from(wallPosts).where(eq(wallPosts.id, gone))).toEqual([])
    expect(await c.db.select().from(studyGroups).where(eq(studyGroups.id, oldId))).toEqual([])
    expect(await c.db.select().from(wallPosts).where(and(eq(wallPosts.spaceType, 'study'), eq(wallPosts.spaceId, oldId)))).toEqual([])
    expect((await waitFor(() => notesOf(ana, 'wall_group'), (n) => n.some((x) => x.title.includes('Grupo parado')))).some((x) => x.title.includes('encerra em 7 dias'))).toBe(true)
  })
})

describe('divisões', () => {
  it('a liderança monta a divisão; ela vira turma com mural; aluno não pode criar', async () => {
    if (!ana.studentId || !caio.studentId) throw new Error('sem matrícula')
    const input = { code: `ING${Date.now().toString(36).slice(-4)}`, name: 'Inglês — Avançado', disciplineId: null, studentIds: [ana.studentId, caio.studentId] }
    await expect(c.wallManager.saveDivision(ana, null, input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const { id } = await c.wallManager.saveDivision(lider, null, input)
    await expect(c.wallManager.saveDivision(lider, null, { ...input, name: 'Outra' })).rejects.toMatchObject({ code: 'CONFLICT' })

    const spaces = (await c.wallManager.spaces(caio)).spaces
    expect(spaces.find((s) => s.space === `g:${id}`)).toMatchObject({ kind: 'divisao', name: 'Inglês — Avançado' })
    await quietly(() => c.wallManager.createPost(caio, { space: `g:${id}`, body: 'Oi turma de inglês' }))

    await c.wallManager.saveDivision(lider, id, { ...input, studentIds: [ana.studentId] })
    await expect(c.wallManager.wall(caio, `g:${id}`)).rejects.toMatchObject({ code: 'NOT_FOUND' })

    await c.wallManager.deleteDivision(lider, id)
    expect(await c.db.select().from(wallPosts).where(eq(wallPosts.spaceId, id))).toEqual([])
    const links = await c.db.select().from(studentGroups).where(and(eq(studentGroups.groupId, id), sql`${studentGroups.deletedAt} IS NULL`))
    expect(links).toEqual([])
  })
})
