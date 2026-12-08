import { describe, expect, it } from 'vitest'
import { passwordProblem } from '@turma/shared'
import { passwordLoginRequest, setPasswordRequest } from '@turma/shared/schemas'
import { hashPassword, verifyPassword } from '../src/lib/password-hash'
import { isLoginLocked, LOGIN_MAX_FAILURES, shouldRenewSession } from '../src/lib/session-rules'

const owner = { name: 'Willen Leolatto', email: 'willen.leolatto.aluno@unifacvest.edu.br' }

describe('passwordProblem', () => {
  it('aceita frase ou senha longa sem exigir símbolo/maiúscula', () => {
    expect(passwordProblem('cafe forte antes da anatomia', owner)).toBeNull()
    expect(passwordProblem('ornitorrinco azul 7', owner)).toBeNull()
    expect(passwordProblem('Tx9!vR2#pq', owner)).toBeNull()
  })

  it('exige de 10 a 128 caracteres', () => {
    expect(passwordProblem('curta123', owner)).toMatch(/pelo menos 10/)
    expect(passwordProblem('a'.repeat(129), owner)).toMatch(/no máximo 128/)
  })

  it('recusa senhas comuns e sequências do teclado', () => {
    for (const p of ['1234567890', 'qwertyuiop', '0987654321', 'aaaaaaaaaaaa', 'abcdefghijkl', 'Password123', 'senha123456']) {
      expect(passwordProblem(p, owner), p).toMatch(/muito comum|adivinhar/)
    }
  })

  it('recusa nome, e-mail e palavras óbvias com números no fim', () => {
    for (const p of ['Willen2026!!', 'leolatto12345', 'medicina2026', 'Unifacvest@2026', 'willenleolatto', 'MedicinaLages1']) {
      expect(passwordProblem(p, owner), p).toMatch(/adivinhar|muito comum/)
    }
  })

  it('ignora acentos e maiúsculas na comparação', () => {
    expect(passwordProblem('MEDICÍNA-2026', owner)).toMatch(/adivinhar/)
  })
})

describe('schemas de senha', () => {
  it('login pede e-mail e senha; troca aceita senha atual opcional', () => {
    expect(passwordLoginRequest.safeParse({ email: 'a@unifacvest.edu.br', password: '' }).success).toBe(false)
    expect(passwordLoginRequest.safeParse({ email: 'a@unifacvest.edu.br', password: 'x' }).success).toBe(true)
    expect(setPasswordRequest.safeParse({ password: 'x'.repeat(10) }).success).toBe(true)
    expect(setPasswordRequest.safeParse({ password: 'x'.repeat(600) }).success).toBe(false)
  })
})

describe('hash de senha (scrypt)', () => {
  it('confere a senha certa e recusa a errada; o hash leva sal próprio', async () => {
    const a = await hashPassword('cafe forte antes da anatomia')
    const b = await hashPassword('cafe forte antes da anatomia')
    expect(a).toMatch(/^scrypt\$16384\$8\$5\$/)
    expect(a).not.toBe(b)
    expect(await verifyPassword('cafe forte antes da anatomia', a)).toBe(true)
    expect(await verifyPassword('cafe forte antes da anatomiA', a)).toBe(false)
  })

  it('hash em formato estranho nunca confere (e não estoura)', async () => {
    expect(await verifyPassword('qualquer', 'texto-qualquer')).toBe(false)
    expect(await verifyPassword('qualquer', 'scrypt$1$1$1$x$y')).toBe(false)
  })
})

describe('sessão e bloqueio', () => {
  const now = new Date('2026-12-08T12:00:00Z')
  const days = (n: number) => new Date(now.getTime() + n * 86_400_000)

  it('renova a sessão no máximo uma vez por dia', () => {
    expect(shouldRenewSession(days(60), now, 60)).toBe(false)
    expect(shouldRenewSession(days(59.5), now, 60)).toBe(false)
    expect(shouldRenewSession(days(58.9), now, 60)).toBe(true)
    expect(shouldRenewSession(days(1), now, 60)).toBe(true)
  })

  it(`bloqueia o e-mail a partir de ${LOGIN_MAX_FAILURES} erros na janela`, () => {
    expect(isLoginLocked(LOGIN_MAX_FAILURES - 1)).toBe(false)
    expect(isLoginLocked(LOGIN_MAX_FAILURES)).toBe(true)
  })
})
