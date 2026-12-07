import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { NotificationResponse, PaginationData } from '@turma/shared'
import { useToast } from '../components/Toasts'
import { api, apiUrl } from './api'

type NotificationPage = PaginationData<NotificationResponse> & { unread: number }

export const NOTIFICATIONS_KEY = ['notifications'] as const
const PAGE_SIZE = 30
/** Reserva caso o tempo real caia (ex.: repasse do Vercel corta a conexão). */
const POLL_MS = 60_000

export function useNotificationsList() {
  return useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => api.post<NotificationPage>('/notifications/list', { offset: 0, limit: PAGE_SIZE }),
    refetchInterval: POLL_MS,
  })
}

/** Liga o canal ao vivo e transforma avisos novos em toasts. Montar uma vez (no layout). */
export function useNotificationFeed() {
  const qc = useQueryClient()
  const toast = useToast()
  const list = useNotificationsList()
  const seen = useRef<Set<string> | null>(null)

  useEffect(() => {
    const source = new EventSource(apiUrl('/notifications/stream'), { withCredentials: true })
    source.addEventListener('changed', () => void qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }))
    return () => source.close()
  }, [qc])

  useEffect(() => {
    const items = list.data?.items
    if (!items) return
    // Na primeira carga só memoriza: toast é para o que chega depois.
    if (seen.current === null) {
      seen.current = new Set(items.map((n) => n.id))
      return
    }
    for (const n of items) {
      if (!seen.current.has(n.id) && !n.read) {
        toast({ id: n.id, title: n.title, body: n.body, link: n.link ?? '/avisos' })
      }
      seen.current.add(n.id)
    }
  }, [list.data, toast])

  return list.data?.unread ?? 0
}
