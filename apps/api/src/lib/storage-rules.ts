import { formatBytes } from '@turma/shared'

/** O plano grátis do Supabase tem 1 GB de Storage; deixamos folga. */
export const STORAGE_QUOTA_BYTES = 800 * 1024 * 1024

export function quotaError(usedBytes: number, incomingBytes: number): string | null {
  if (usedBytes + incomingBytes <= STORAGE_QUOTA_BYTES) return null
  return `Sem espaço para este arquivo (${formatBytes(usedBytes)} de ${formatBytes(STORAGE_QUOTA_BYTES)} usados). Suba no Drive da turma e cole o link, ou peça ao admin para apagar arquivos antigos.`
}

/** Caminho no bucket só pode ser um que a própria API gerou: "<disciplina|geral|mural>/<uuid>-<nome-seguro>". */
export const STORAGE_PATH_PATTERN = /^(geral|mural|[0-9a-f-]{36})\/[0-9a-f-]{36}-[a-z0-9-]+(\.[a-z0-9]{1,5})?$/

export type StorageDriver = 'supabase' | 'local' | 'off'

/**
 * Onde ficam os arquivos de Materiais. `STORAGE_DRIVER=auto` (padrão) mantém o comportamento antigo:
 * Supabase se houver credenciais; disco local só em desenvolvimento. Na VPS: `STORAGE_DRIVER=local`
 * (pasta num volume do Docker, links assinados pela própria API).
 */
export function pickStorageDriver(opts: {
  driver: 'auto' | StorageDriver
  nodeEnv: string
  hasSupabase: boolean
}): StorageDriver {
  if (opts.driver === 'supabase') return opts.hasSupabase ? 'supabase' : 'off'
  if (opts.driver !== 'auto') return opts.driver
  if (opts.hasSupabase) return 'supabase'
  return opts.nodeEnv === 'development' ? 'local' : 'off'
}

/** Tipo de conteúdo ao servir um arquivo local, pela extensão (o caminho só tem extensões aceitas no envio). */
export function contentTypeForPath(path: string): string {
  const ext = /\.([a-z0-9]{1,5})$/.exec(path)?.[1] ?? ''
  const types: Record<string, string> = {
    pdf: 'application/pdf',
    txt: 'text/plain; charset=utf-8',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
  }
  return types[ext] ?? 'application/octet-stream'
}
