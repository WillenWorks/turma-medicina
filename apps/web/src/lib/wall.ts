import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { WallResponse, WallSpaceKind, WallsResponse } from '@turma/shared'
import { api, apiUrl } from './api'

// Nada do mural vai para a cópia offline (offline-cache.ts só guarda chaves listadas lá).
export const WALLS_KEY = ['walls']
export const wallKey = (space: string) => ['wall', space]

export const SPACE_KIND_LABELS: Record<WallSpaceKind, string> = {
  turma: 'Turma',
  subturma: 'Subturma',
  divisao: 'Divisão',
  estudo: 'Grupo de estudo',
}

export const useWalls = () => useQuery({ queryKey: WALLS_KEY, queryFn: () => api.get<WallsResponse>('/walls') })

export const useWall = (space: string) =>
  useQuery({ queryKey: wallKey(space), queryFn: () => api.get<WallResponse>('/walls/detail', { space }), enabled: space.length > 0, retry: false })

export const useClassmates = (enabled = true) =>
  useQuery({
    queryKey: ['classmates'],
    queryFn: () => api.get<{ studentId: string; name: string }[]>('/study-groups/classmates'),
    enabled,
    staleTime: 10 * 60_000,
  })

/** O servidor avisa (SSE) quando o mural muda; a tela recarrega. */
export function useWallStream(space: string, enabled: boolean) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!enabled) return
    const url = apiUrl('/walls/stream')
    url.searchParams.set('space', space)
    const source = new EventSource(url, { withCredentials: true })
    source.addEventListener('changed', () => void qc.invalidateQueries({ queryKey: wallKey(space) }))
    return () => source.close()
  }, [qc, space, enabled])
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'agora'
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
}
