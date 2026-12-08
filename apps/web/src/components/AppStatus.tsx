import { useQueryClient } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatTime } from '../lib/dates'
import { useOnline } from '../lib/offline-cache'
import { applyUpdate, setAppBadge, usePwa } from '../lib/pwa'
import { useToast } from './Toasts'

/** Faixa "Sem conexão — mostrando dados de 14:32" (spec 0012). */
export function OfflineBanner() {
  const online = useOnline()
  const qc = useQueryClient()
  if (online) return null
  const last = Math.max(0, ...qc.getQueryCache().getAll().map((q) => q.state.dataUpdatedAt))
  return (
    <div role="status" className="flex items-center gap-2 bg-gold-100 px-4 py-2 text-sm text-ink">
      <WifiOff size={16} aria-hidden className="shrink-0" />
      <span>
        <strong>Sem conexão</strong>
        {last > 0 ? ` — mostrando dados de ${formatTime(new Date(last).toISOString())}` : ''}. Para mudar algo, aguarde a internet voltar.
      </span>
    </div>
  )
}

const UPDATE_TOAST_MS = 24 * 60 * 60_000

/** Versão nova publicada: aviso com "Atualizar" (recarrega já com a versão nova). */
export function UpdatePrompt() {
  const { waitingWorker } = usePwa()
  const toast = useToast()
  const shown = useRef<ServiceWorker | null>(null)
  useEffect(() => {
    if (!waitingWorker || shown.current === waitingWorker) return
    shown.current = waitingWorker
    toast({
      title: 'Nova versão disponível',
      body: 'Toque em Atualizar para usá-la.',
      durationMs: UPDATE_TOAST_MS,
      action: { label: 'Atualizar', onClick: applyUpdate },
    })
  }, [waitingWorker, toast])
  return null
}

/** Não lidos no ícone do app instalado. */
export function useAppBadge(unread: number) {
  useEffect(() => setAppBadge(unread), [unread])
}
