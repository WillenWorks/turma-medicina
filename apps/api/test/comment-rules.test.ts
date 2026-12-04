import { describe, expect, it } from 'vitest'
import { canDeleteComment, canEditComment, parseSessionTarget } from '../src/lib/comment-rules'

describe('parseSessionTarget', () => {
  it('separa aula e data', () => {
    expect(parseSessionTarget('6f1c2a3b-0000-4000-8000-000000000001:2026-12-09')).toEqual({ slotId: '6f1c2a3b-0000-4000-8000-000000000001', date: '2026-12-09' })
  })
  it('recusa formato inválido', () => {
    expect(parseSessionTarget('qualquer-coisa')).toBeNull()
    expect(parseSessionTarget('6f1c2a3b-0000-4000-8000-000000000001:09/12/2026')).toBeNull()
  })
})

describe('permissões de comentário', () => {
  it('só o autor edita', () => {
    expect(canEditComment({ authorId: 'u1', userId: 'u1' })).toBe(true)
    expect(canEditComment({ authorId: 'u1', userId: 'u2' })).toBe(false)
  })
  it('autor ou moderador apagam', () => {
    expect(canDeleteComment({ authorId: 'u1', userId: 'u1', isModerator: false })).toBe(true)
    expect(canDeleteComment({ authorId: 'u1', userId: 'u2', isModerator: true })).toBe(true)
    expect(canDeleteComment({ authorId: 'u1', userId: 'u2', isModerator: false })).toBe(false)
  })
})
