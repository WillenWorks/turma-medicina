import { keysToCamel, keysToSnake } from '@turma/shared'

// Em produção a API fica atrás do próprio site (/api, repassado pelo Vercel); a variável vira opcional.
export const API_BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3333')

/** Aceita base absoluta (dev: http://localhost:3333) ou relativa (produção: /api, repassada pelo Vercel). */
export function apiUrl(path: string): URL {
  const base = new URL(API_BASE.endsWith('/') ? API_BASE : API_BASE + '/', window.location.origin)
  return new URL(path.replace(/^\/+/, ''), base)
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details: { field: string; message: string }[] = [],
  ) {
    super(message)
  }
}

type Query = Record<string, string | undefined>

async function request<T>(method: 'GET' | 'POST', path: string, opts: { query?: Query; body?: unknown } = {}): Promise<T> {
  const url = apiUrl(path)
  for (const [k, v] of Object.entries(keysToSnake(opts.query ?? {}) as Query)) {
    if (v !== undefined) {
      url.searchParams.set(k, v)
    }
  }
  // Sem internet o site mostra a cópia guardada; mudar algo precisa do servidor.
  if (method === 'POST' && !navigator.onLine) {
    throw new ApiError('Sem conexão. Tente de novo quando a internet voltar.', 0, 'OFFLINE')
  }
  let res: Response
  try {
    res = await fetch(url, {
      method,
      credentials: 'include',
      headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body !== undefined ? JSON.stringify(keysToSnake(opts.body)) : undefined,
    })
  } catch {
    throw new ApiError('Sem conexão com o servidor. Verifique se a API está rodando.', 0, 'NETWORK')
  }
  const data: unknown = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const err = (data as { error?: { message?: string; code?: string; details?: { field: string; message: string }[] } } | null)?.error
    throw new ApiError(err?.message || 'Algo deu errado. Tente novamente.', res.status, err?.code ?? 'UNKNOWN', err?.details ?? [])
  }
  return keysToCamel(data) as T
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown, query?: Query) => request<T>('POST', path, { body, query }),
}
