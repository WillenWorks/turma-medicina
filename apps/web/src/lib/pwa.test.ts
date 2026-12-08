import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isIos, isStandalone } from './pwa'
import { OFFLINE_MAX_AGE_MS, isFreshSnapshot, shouldPersistQuery } from './offline-cache'

type Policy = 'none' | 'asset' | 'page' | 'static'

/** Carrega a regra do service worker real (public/sw.js) sem registrar nada. */
function loadSwPolicy(): (req: { method: string; url: string; mode: string }, origin: string) => Policy {
  const code = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
  const fakeSelf = { addEventListener: () => {}, location: { origin: 'https://site.test' } }
  return new Function('self', `${code}\nreturn cachePolicy`)(fakeSelf)
}

describe('service worker: o que guarda', () => {
  const policy = loadSwPolicy()
  const o = 'https://site.test'
  const get = (path: string, mode = 'no-cors') => policy({ method: 'GET', url: o + path, mode }, o)

  it('arquivos com hash do build: cache primeiro', () => {
    expect(get('/assets/index-abc123.js')).toBe('asset')
    expect(get('/assets/source-sans-3-latin.woff2')).toBe('asset')
  })

  it('navegação (qualquer rota do site): rede primeiro, com a última página guardada', () => {
    expect(get('/', 'navigate')).toBe('page')
    expect(get('/agenda?visao=semana', 'navigate')).toBe('page')
  })

  it('nunca guarda a API (dados pessoais e sessão)', () => {
    expect(get('/api/auth/me')).toBe('none')
    expect(get('/api/agenda?from=2026-12-01', 'navigate')).toBe('none')
    expect(get('/api/materials/open?id=x', 'navigate')).toBe('none')
  })

  it('ícones e manifesto: guardados e atualizados em segundo plano', () => {
    expect(get('/icon-192.png')).toBe('static')
    expect(get('/manifest.webmanifest')).toBe('static')
  })

  it('não mexe em POST, outros domínios nem no próprio sw.js', () => {
    expect(policy({ method: 'POST', url: o + '/assets/x.js', mode: 'cors' }, o)).toBe('none')
    expect(get('/sw.js')).toBe('none')
    expect(policy({ method: 'GET', url: 'https://accounts.google.com/gsi/client', mode: 'no-cors' }, o)).toBe('none')
    expect(policy({ method: 'GET', url: 'http://localhost:3333/agenda', mode: 'cors' }, o)).toBe('none')
  })
})

describe('detecção de iPhone e app instalado', () => {
  it('iPhone e iPad (inclusive iPad que se diz Mac)', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 0)).toBe(true)
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari', 5)).toBe(true)
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari', 0)).toBe(false)
    expect(isIos('Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/131.0 Mobile', 5)).toBe(false)
  })

  it('instalado: display standalone ou navigator.standalone do iPhone', () => {
    expect(isStandalone(true, undefined)).toBe(true)
    expect(isStandalone(false, true)).toBe(true)
    expect(isStandalone(false, undefined)).toBe(false)
  })
})

describe('dados guardados para usar sem internet', () => {
  it('guarda só o que é consulta da própria pessoa', () => {
    for (const key of [['me'], ['agenda', '2026-12-01', '2026-12-14'], ['tasks', 'pendentes'], ['disciplines'], ['discipline', 'x'], ['groups'], ['notifications']]) {
      expect(shouldPersistQuery(key)).toBe(true)
    }
    for (const key of [['admin', 'users'], ['search', 'citologia'], ['history', 'event', 'x'], ['comments', 'task', 'x']]) {
      expect(shouldPersistQuery(key)).toBe(false)
    }
  })

  it('descarta cópia com mais de 7 dias ou de outra versão', () => {
    const now = new Date('2026-12-08T12:00:00Z').getTime()
    expect(isFreshSnapshot({ version: 1, savedAt: now - 60_000 }, now)).toBe(true)
    expect(isFreshSnapshot({ version: 1, savedAt: now - OFFLINE_MAX_AGE_MS - 1 }, now)).toBe(false)
    expect(isFreshSnapshot({ version: 0, savedAt: now }, now)).toBe(false)
    expect(isFreshSnapshot(null, now)).toBe(false)
  })
})
