import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { wallAttachments, wallPosts } from '../../src/db/schema'
import { TERMS_VERSION } from '../../src/managers/wall-manager'
import type { UserRow } from '../../src/repositories/types'
import type { FileStorage } from '../../src/services/file-storage'
import { makeUser, quietly, testContainer } from './helpers'

/** Anexos do mural (spec 0031), com um armazenamento em memória no lugar do disco. */
const c = testContainer()
afterAll(() => c.pool.end())

const removed: string[] = []
const memory: FileStorage = {
  enabled: true,
  uploadTarget: async (path, mime) => ({ url: `mem://put/${path}`, method: 'PUT', headers: { 'Content-Type': mime } }),
  downloadUrl: async (path) => `mem://get/${path}`,
  remove: async (path) => void removed.push(path),
}
c.wallManager.storage = memory

let ana: UserRow
let bia: UserRow
let caio: UserRow
let lider: UserRow
let space: string

const upload = (u: UserRow, s: string, fileName = 'caso.pdf', sizeBytes = 1000) =>
  c.wallManager.attachmentUploadUrl(u, { space: s, fileName, sizeBytes, mimeType: '' })

beforeAll(async () => {
  ana = await makeUser(c, { groups: ['P1', 'A', 'A1'], name: 'Ana Anexo' })
  bia = await makeUser(c, { groups: ['P1', 'A', 'A1'], name: 'Bia Anexo' })
  caio = await makeUser(c, { groups: ['P1', 'B', 'B1'], name: 'Caio Anexo' })
  lider = await makeUser(c, { role: 'lider', groups: ['P1', 'B', 'B2'], name: 'Lider Anexo' })
  for (const u of [ana, bia, caio, lider]) await c.wallManager.acceptTerms(u, TERMS_VERSION)
  if (!bia.studentId) throw new Error('sem matrícula')
  space = (await quietly(() => c.wallManager.createStudyGroup(ana, { name: 'PBL 3', endsOn: null, studentIds: [bia.studentId!] }))).space
})

describe('anexos do mural', () => {
  it('membro envia e publica; o grupo vê com link; quem não é membro não envia nem vê', async () => {
    const pdf = await upload(ana, space)
    const img = await upload(ana, space, 'Esquema.PNG', 2000)
    expect(pdf.url).toMatch(/^mem:\/\/put\/mural\//)
    expect(img.mimeType).toBe('image/png')
    await expect(upload(caio, space)).rejects.toMatchObject({ code: 'NOT_FOUND' })

    const { id } = await quietly(() => c.wallManager.createPost(ana, { space, body: '', attachmentIds: [pdf.id, img.id] }))
    const seen = await c.wallManager.wall(bia, space)
    const post = seen.posts.find((p) => p.id === id)!
    expect(post.body).toBe('')
    expect(post.attachments.map((a) => [a.name, a.image])).toEqual([
      ['caso.pdf', false],
      ['Esquema.PNG', true],
    ])
    expect(post.attachments[0]!.url).toMatch(/^mem:\/\/get\/mural\//)
    await expect(c.wallManager.wall(caio, space)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('não aceita anexo de outra pessoa, já publicado, de outro mural nem tipo proibido', async () => {
    const mine = await upload(ana, space)
    await expect(c.wallManager.createPost(bia, { space, body: 'x', attachmentIds: [mine.id] })).rejects.toMatchObject({ code: 'VALIDATION' })
    await quietly(() => c.wallManager.createPost(ana, { space, body: 'ok', attachmentIds: [mine.id] }))
    await expect(c.wallManager.createPost(ana, { space, body: 'de novo', attachmentIds: [mine.id] })).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(upload(ana, space, 'virus.exe')).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(upload(ana, space, 'grande.pdf', 11 * 1024 * 1024)).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('postagem denunciada esconde os anexos do grupo; a liderança vê na fila', async () => {
    const f = await upload(bia, space, 'foto.jpg')
    const { id } = await quietly(() => c.wallManager.createPost(bia, { space, body: 'olhem', attachmentIds: [f.id] }))
    await quietly(() => c.wallManager.report(ana, id, { reason: 'paciente' }))
    expect((await c.wallManager.wall(ana, space)).posts.find((p) => p.id === id)!.attachments).toEqual([])
    expect((await c.wallManager.wall(bia, space)).posts.find((p) => p.id === id)!.attachments).toHaveLength(1)
    const queue = await c.wallManager.reports(lider)
    expect(queue.find((r) => r.postId === id)!.attachments.map((a) => a.name)).toEqual(['foto.jpg'])
  })

  it('grupo encerrado não recebe anexos', async () => {
    const { space: s } = await quietly(() => c.wallManager.createStudyGroup(ana, { name: 'Encerra', endsOn: null, studentIds: [] }))
    await c.wallManager.closeStudyGroup(ana, s.slice(2))
    await expect(upload(ana, s)).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('rotina apaga pendentes de mais de 1 dia e os arquivos de postagens excluídas de vez', async () => {
    const pending = await upload(ana, space, 'esquecido.pdf')
    await c.db.update(wallAttachments).set({ createdAt: sql`now() - interval '2 days'` }).where(eq(wallAttachments.id, pending.id))
    const used = await upload(ana, space, 'apagado.pdf')
    const { id } = await quietly(() => c.wallManager.createPost(ana, { space, body: 'vai sumir', attachmentIds: [used.id] }))
    await c.wallManager.deletePost(ana, id)
    await c.db.update(wallPosts).set({ deletedAt: sql`now() - interval '31 days'` }).where(eq(wallPosts.id, id))

    await quietly(() => c.wallManager.runMaintenance())
    expect(await c.db.select().from(wallAttachments).where(eq(wallAttachments.id, pending.id))).toEqual([])
    expect(await c.db.select().from(wallAttachments).where(eq(wallAttachments.id, used.id))).toEqual([])
    expect(removed.some((p) => p.endsWith('esquecido.pdf'))).toBe(true)
    expect(removed.some((p) => p.endsWith('apagado.pdf'))).toBe(true)
  })
})
