import { describe, expect, it } from 'vitest'
import { wallStoragePathFor } from '@turma/shared'
import { contentTypeForPath, STORAGE_PATH_PATTERN } from '../src/lib/storage-rules'
import { attachmentProblem, visibleAttachments } from '../src/lib/wall-rules'

const space = { type: 'study' as const, id: '11111111-1111-4111-8111-111111111111' }
const mine = { id: 'a1', userId: 'u1', spaceType: 'study', spaceId: space.id, postId: null }

describe('anexos do mural (spec 0031)', () => {
  it('aceita só anexos próprios, do mesmo mural e ainda não publicados', () => {
    expect(attachmentProblem(['a1'], [mine], 'u1', space)).toBeNull()
    expect(attachmentProblem(['a1'], [mine], 'u2', space)).toMatch(/não encontrado/)
    expect(attachmentProblem(['a1'], [{ ...mine, spaceId: '22222222-2222-4222-8222-222222222222' }], 'u1', space)).toMatch(/não encontrado/)
    expect(attachmentProblem(['a1'], [{ ...mine, postId: 'p1' }], 'u1', space)).toMatch(/já foi publicado/)
    expect(attachmentProblem(['a1', 'a1'], [mine], 'u1', space)).toMatch(/repetido/)
    expect(attachmentProblem(['zz'], [mine], 'u1', space)).toMatch(/não encontrado/)
  })

  it('anexos de postagem oculta só aparecem para quem postou', () => {
    const hidden = { userId: 'u1', hiddenAt: new Date() }
    expect(visibleAttachments(hidden, 'u1', [1, 2])).toEqual([1, 2])
    expect(visibleAttachments(hidden, 'u2', [1, 2])).toEqual([])
    expect(visibleAttachments({ userId: 'u1', hiddenAt: null }, 'u2', [1])).toEqual([1])
  })

  it('caminho do mural é aceito e tem tipo pela extensão', () => {
    const path = wallStoragePathFor('33333333-3333-4333-8333-333333333333', 'Caso PBL 2 (foto).JPG')
    expect(path).toBe('mural/33333333-3333-4333-8333-333333333333-caso-pbl-2-foto.jpg')
    expect(STORAGE_PATH_PATTERN.test(path)).toBe(true)
    expect(contentTypeForPath(path)).toBe('image/jpeg')
    expect(contentTypeForPath('mural/x-a.png')).toBe('image/png')
    expect(contentTypeForPath('mural/x-a.docx')).toBe('application/octet-stream')
  })
})
