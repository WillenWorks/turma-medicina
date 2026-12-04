import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { keysToSnake } from '@turma/shared'
import { apiUrl } from './api'

/** Mantém a tela da aula viva: o servidor avisa por SSE e a gente recarrega os dados. */
export function useSessionStream(slotId: string, date: string) {
  const qc = useQueryClient()
  useEffect(() => {
    const url = apiUrl('/sessions/stream')
    for (const [k, v] of Object.entries(keysToSnake({ slotId, date }) as Record<string, string>)) url.searchParams.set(k, v)
    const source = new EventSource(url, { withCredentials: true })
    source.addEventListener('changed', () => {
      void qc.invalidateQueries({ queryKey: ['session', slotId, date] })
      void qc.invalidateQueries({ queryKey: ['agenda'] })
      void qc.invalidateQueries({ queryKey: ['comments', 'session', `${slotId}:${date}`] })
    })
    return () => source.close()
  }, [qc, slotId, date])
}
