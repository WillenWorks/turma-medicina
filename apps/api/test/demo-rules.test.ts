import { describe, expect, it } from 'vitest'
import { demoLoginAllowed, isProductionOrigin } from '../src/lib/demo-rules'

const base = { NODE_ENV: 'production' as const, DEV_LOGIN_ENABLED: false, DEMO_LOGIN_ENABLED: false, WEB_ORIGIN: 'https://dev.memorymed.cloud' }

describe('modo demonstração', () => {
  it('fica desligado por padrão', () => {
    expect(demoLoginAllowed(base)).toBe(false)
  })
  it('liga na homologação com DEMO_LOGIN_ENABLED', () => {
    expect(demoLoginAllowed({ ...base, DEMO_LOGIN_ENABLED: true })).toBe(true)
  })
  it('liga no desenvolvimento local com DEV_LOGIN_ENABLED', () => {
    expect(demoLoginAllowed({ ...base, NODE_ENV: 'development', DEV_LOGIN_ENABLED: true, WEB_ORIGIN: 'http://localhost:5173' })).toBe(true)
  })
  it('DEV_LOGIN_ENABLED sozinho não vale fora do desenvolvimento', () => {
    expect(demoLoginAllowed({ ...base, DEV_LOGIN_ENABLED: true })).toBe(false)
  })
  it('nunca liga na produção, mesmo com a variável', () => {
    expect(demoLoginAllowed({ ...base, DEMO_LOGIN_ENABLED: true, WEB_ORIGIN: 'https://t1.memorymed.cloud' })).toBe(false)
    expect(demoLoginAllowed({ ...base, DEMO_LOGIN_ENABLED: true, WEB_ORIGIN: 'https://T1.memorymed.cloud/' })).toBe(false)
  })
  it('reconhece o endereço de produção', () => {
    expect(isProductionOrigin('https://t1.memorymed.cloud')).toBe(true)
    expect(isProductionOrigin('https://dev.memorymed.cloud')).toBe(false)
    expect(isProductionOrigin('não é url')).toBe(false)
  })
})
