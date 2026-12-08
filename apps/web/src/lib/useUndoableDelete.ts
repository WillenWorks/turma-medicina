import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../components/Toasts'
import { api, ApiError } from './api'

const UNDO_TOAST_MS = 8000

type Kind = 'events' | 'tasks' | 'materials'

/**
 * Apaga e mostra "… apagado — Desfazer" por 8 s (spec 0011). A API aceita desfazer até 10 min depois.
 * `label` vira o título do aviso: "Prova apagada", "Tarefa apagada"…
 */
export function useUndoableDelete(kind: Kind, onDeleted?: () => void) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (v: { id: string; label: string }) => api.post(`/${kind}/delete`, undefined, { id: v.id }),
    onSuccess: async (_data, v) => {
      await qc.invalidateQueries()
      onDeleted?.()
      toast({
        title: v.label,
        tone: 'success',
        durationMs: UNDO_TOAST_MS,
        action: {
          label: 'Desfazer',
          onClick: () => {
            api
              .post(`/${kind}/restore`, undefined, { id: v.id })
              .then(() => qc.invalidateQueries())
              .catch((err: unknown) => toast({ title: 'Não deu para desfazer', body: err instanceof ApiError ? err.message : null, tone: 'error' }))
          },
        },
      })
    },
  })
}
