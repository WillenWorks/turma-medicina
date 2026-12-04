import { afterEach, describe, expect, it, vi } from 'vitest'

describe('apiUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('funciona com base absoluta (desenvolvimento)', async () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3333')
    const { apiUrl } = await import('./api')
    expect(apiUrl('/auth/me').href).toBe('http://localhost:3333/auth/me')
  })

  it('funciona com base relativa /api (produção no Vercel)', async () => {
    vi.stubEnv('VITE_API_URL', '/api')
    const { apiUrl } = await import('./api')
    expect(apiUrl('/auth/me').href).toBe(`${window.location.origin}/api/auth/me`)
  })
})
