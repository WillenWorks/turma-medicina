import { describe, expect, it } from 'vitest'
import { pickStorageDriver } from '../src/lib/storage-rules'

describe('pickStorageDriver', () => {
  it('auto: Supabase quando há credenciais', () => {
    expect(pickStorageDriver({ driver: 'auto', nodeEnv: 'production', hasSupabase: true })).toBe('supabase')
  })
  it('auto: disco local só em desenvolvimento', () => {
    expect(pickStorageDriver({ driver: 'auto', nodeEnv: 'development', hasSupabase: false })).toBe('local')
    expect(pickStorageDriver({ driver: 'auto', nodeEnv: 'production', hasSupabase: false })).toBe('off')
  })
  it('local em produção quando pedido (VPS)', () => {
    expect(pickStorageDriver({ driver: 'local', nodeEnv: 'production', hasSupabase: true })).toBe('local')
  })
  it('supabase sem credenciais fica desligado', () => {
    expect(pickStorageDriver({ driver: 'supabase', nodeEnv: 'production', hasSupabase: false })).toBe('off')
  })
  it('off desliga mesmo com credenciais', () => {
    expect(pickStorageDriver({ driver: 'off', nodeEnv: 'development', hasSupabase: true })).toBe('off')
  })
})
