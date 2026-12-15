import { useQuery } from '@tanstack/react-query'
import { api } from './api'

const KEY = 'turma-convite'

/** Convite por link (spec 0025): ?convite=… vira um valor da aba e sai do endereço (não fica no histórico). */
function readInvite(): string | null {
  const url = new URL(window.location.href)
  const fromUrl = url.searchParams.get('convite')
  if (fromUrl) {
    sessionStorage.setItem(KEY, fromUrl)
    url.searchParams.delete('convite')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    return fromUrl
  }
  return sessionStorage.getItem(KEY)
}

export function clearInvite() {
  sessionStorage.removeItem(KEY)
}

export function useInvite() {
  const token = readInvite()
  const q = useQuery({
    queryKey: ['invite-check', token],
    queryFn: () => api.get<{ valid: boolean; message: string | null }>('/invites/check', { token: token ?? '' }),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  })
  return { token: q.data?.valid ? token : null, problem: token && q.data && !q.data.valid ? q.data.message : null }
}
