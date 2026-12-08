import { beforeEach, describe, expect, it } from 'vitest'
import { AuthManager, type AuthRepositories, type GoogleIdentity } from '../src/managers/auth-manager'
import { AppError } from '../src/lib/errors'
import type { StudentRow, UserRow } from '../src/repositories/types'

function makeRepos() {
  const users: UserRow[] = []
  const students: StudentRow[] = [
    { id: 's1', codigo: '15726', nome: 'WILLEN LEOLATTO CARNEIRO', situacao: 'CURSANDO', linkedUserId: null },
    { id: 's2', codigo: '2439288', nome: 'MARIA EDUARDA BUSATO MEDEIROS', situacao: 'CURSANDO', linkedUserId: null },
    { id: 's3', codigo: '2438141', nome: 'MARIA LUIZA PASSOS MEDEIROS', situacao: 'CURSANDO', linkedUserId: null },
    { id: 's4', codigo: '999', nome: 'ALUNO TRANCADO', situacao: 'TRANCADO', linkedUserId: null },
    { id: 's5', codigo: '2438249', nome: 'MARIA EDUARDA FARIAS GARCIA', situacao: 'CURSANDO', linkedUserId: null, grantedRole: 'vice_lider' },
  ]
  const requests: { userId: string; codigo: string | null; reason: string }[] = []
  const sessions: { userId: string; restricted: boolean }[] = []
  /** Por padrão todos já têm senha; os testes da spec 0017 tiram de quem precisarem. */
  const withoutPassword = new Set<string>()
  let seq = 0
  const repos: AuthRepositories = {
    users: {
      async byGoogleSub(sub) { return users.find((u) => u.googleSub === sub) ?? null },
      async byEmail(email) { return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null },
      async byId(id) { return users.find((u) => u.id === id) ?? null },
      async insert(u) { const row = { ...u, id: `u${++seq}` }; users.push(row); return row },
      async update(id, patch) { const u = users.find((x) => x.id === id)!; Object.assign(u, patch); return u },
    },
    students: {
      async byId(id) { return students.find((s) => s.id === id) ?? null },
      async byCodigo(codigo) { return students.find((s) => s.codigo === codigo) ?? null },
      async listActive() { return students.filter((s) => s.situacao === 'CURSANDO') },
      async link(studentId, userId) { students.find((s) => s.id === studentId)!.linkedUserId = userId },
    },
    accessRequests: {
      async hasPending(userId) { return requests.some((r) => r.userId === userId) },
      async create(userId, codigo, reason) { requests.push({ userId, codigo, reason }) },
    },
    sessions: {
      async create(userId, _ua, options) { sessions.push({ userId, restricted: options?.restricted ?? false }); return `token-${userId}` },
    },
    passwords: {
      async has(userId) { return !withoutPassword.has(userId) },
    },
  }
  return { repos, users, students, requests, sessions, withoutPassword }
}

const identity = (over: Partial<GoogleIdentity> = {}): GoogleIdentity => ({
  sub: 'g-1',
  email: 'willen.carneiro@unifacvest.edu.br',
  emailVerified: true,
  hostedDomain: 'unifacvest.edu.br',
  name: 'Willen Carneiro',
  picture: null,
  ...over,
})

describe('AuthManager.login', () => {
  let ctx: ReturnType<typeof makeRepos>
  let manager: AuthManager

  beforeEach(() => {
    ctx = makeRepos()
    manager = new AuthManager({
      repos: ctx.repos,
      allowedDomain: 'unifacvest.edu.br',
      roleGrants: { admin: ['admin@unifacvest.edu.br'], lider: ['lider@unifacvest.edu.br'], vice_lider: [] },
    })
  })

  it('recusa e-mail fora do domínio institucional', async () => {
    await expect(manager.login(identity({ email: 'x@gmail.com', hostedDomain: null }))).rejects.toMatchObject({ code: 'DOMAIN_NOT_ALLOWED' })
  })

  it('recusa quando o claim hd não confere (conta Google comum com e-mail do domínio)', async () => {
    await expect(manager.login(identity({ hostedDomain: null }))).rejects.toBeInstanceOf(AppError)
  })

  it('recusa e-mail não verificado', async () => {
    await expect(manager.login(identity({ emailVerified: false }))).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' })
  })

  it('vincula automaticamente quando o nome identifica um único aluno', async () => {
    const result = await manager.login(identity())
    expect(result.status).toBe('active')
    expect(ctx.students[0]?.linkedUserId).toBe(result.user.id)
    expect(result.sessionToken).toBe(`token-${result.user.id}`)
  })

  it('pede a matrícula quando o nome é ambíguo', async () => {
    const result = await manager.login(identity({ sub: 'g-2', email: 'maria@unifacvest.edu.br', name: 'Maria Medeiros' }))
    expect(result.status).toBe('needs_claim')
  })

  it('reaproveita a conta no segundo login', async () => {
    const first = await manager.login(identity())
    const second = await manager.login(identity({ name: 'Willen L. Carneiro' }))
    expect(second.user.id).toBe(first.user.id)
    expect(ctx.users).toHaveLength(1)
  })

  it('aplica o papel de líder configurado no .env', async () => {
    const result = await manager.login(identity({ sub: 'g-8', email: 'Lider@unifacvest.edu.br', name: 'Willen Carneiro' }))
    expect(result.user.role).toBe('lider')
  })

  it('promove conta já existente quando o e-mail entra na configuração', async () => {
    const first = await manager.login(identity({ sub: 'g-7', email: 'lider@unifacvest.edu.br' }))
    ctx.users[0]!.role = 'aluno'
    const second = await manager.login(identity({ sub: 'g-7', email: 'lider@unifacvest.edu.br' }))
    expect(second.user.id).toBe(first.user.id)
    expect(second.user.role).toBe('lider')
  })

  it('aplica o papel atribuído à matrícula quando a pessoa entra', async () => {
    const result = await manager.login(identity({ sub: 'g-20', email: 'maria.farias.aluno@unifacvest.edu.br', name: 'Maria Farias' }))
    expect(result.status).toBe('active')
    expect(result.user.role).toBe('vice_lider')
  })

  it('torna admin quem está em ADMIN_EMAILS, mesmo sem vínculo', async () => {
    const result = await manager.login(identity({ sub: 'g-9', email: 'admin@unifacvest.edu.br', name: 'TI' }))
    expect(result.user.role).toBe('admin')
    expect(result.status).toBe('active')
  })
})

describe('AuthManager.claim', () => {
  let ctx: ReturnType<typeof makeRepos>
  let manager: AuthManager

  beforeEach(() => {
    ctx = makeRepos()
    manager = new AuthManager({ repos: ctx.repos, allowedDomain: 'unifacvest.edu.br', roleGrants: { admin: [], lider: [], vice_lider: [] } })
  })

  async function loginMaria() {
    return manager.login(identity({ sub: 'g-2', email: 'maria@unifacvest.edu.br', name: 'Maria Medeiros' }))
  }

  it('vincula quando a matrícula existe, está livre e o nome confere', async () => {
    const { user } = await loginMaria()
    const status = await manager.claim(user.id, '2438141')
    expect(status).toBe('active')
    expect(ctx.students[2]?.linkedUserId).toBe(user.id)
  })

  it('responde "não encontrada" para matrícula inexistente', async () => {
    const { user } = await loginMaria()
    await expect(manager.claim(user.id, '123456')).rejects.toMatchObject({ code: 'STUDENT_NOT_FOUND' })
  })

  it('abre pedido de acesso quando o nome não confere', async () => {
    const { user } = await loginMaria()
    const status = await manager.claim(user.id, '15726')
    expect(status).toBe('pending_approval')
    expect(ctx.requests).toEqual([{ userId: user.id, codigo: '15726', reason: 'name_mismatch' }])
    expect(ctx.students[0]?.linkedUserId).toBeNull()
  })

  it('abre pedido de acesso quando a matrícula já está vinculada a outra conta', async () => {
    const { user } = await loginMaria()
    ctx.students[2]!.linkedUserId = 'outra-conta'
    const status = await manager.claim(user.id, '2438141')
    expect(status).toBe('pending_approval')
    expect(ctx.requests[0]?.reason).toBe('already_linked')
  })

  it('bloqueia aluno com situação diferente de CURSANDO', async () => {
    const { user } = await manager.login(identity({ sub: 'g-3', email: 'trancado@unifacvest.edu.br', name: 'Aluno Trancado' }))
    await expect(manager.claim(user.id, '999')).rejects.toMatchObject({ code: 'STUDENT_INACTIVE' })
  })
})

describe('AuthManager — senha obrigatória (spec 0017)', () => {
  let ctx: ReturnType<typeof makeRepos>
  let manager: AuthManager

  beforeEach(() => {
    ctx = makeRepos()
    manager = new AuthManager({ repos: ctx.repos, allowedDomain: 'unifacvest.edu.br', roleGrants: { admin: [], lider: [], vice_lider: [] } })
  })

  it('sem senha criada, o status é needs_password antes de tudo (até de admin)', async () => {
    ctx.withoutPassword.add('u1')
    const result = await manager.login(identity(), undefined, 'code')
    expect(result.status).toBe('needs_password')
    expect(ctx.sessions[0]).toEqual({ userId: 'u1', restricted: false })
  })

  it('código para quem já tem senha abre só a sessão restrita de "Esqueci a senha"', async () => {
    const result = await manager.login(identity(), undefined, 'code')
    expect(result.status).toBe('needs_password')
    expect(ctx.sessions[0]).toEqual({ userId: 'u1', restricted: true })
    expect(await manager.statusOf(result.user)).toBe('active')
  })

  it('openSession (senha conferida) abre sessão normal', async () => {
    const { user } = await manager.login(identity())
    const result = await manager.openSession(user)
    expect(result.status).toBe('active')
    expect(ctx.sessions[1]).toEqual({ userId: user.id, restricted: false })
  })

  it('openSession recusa matrícula que deixou de estar "cursando"', async () => {
    const { user } = await manager.login(identity())
    ctx.students.find((s) => s.id === user.studentId)!.situacao = 'TRANCADO'
    await expect(manager.openSession(user)).rejects.toMatchObject({ code: 'STUDENT_INACTIVE' })
  })
})
