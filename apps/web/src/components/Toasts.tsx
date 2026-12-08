import { Bell, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

export interface Toast {
  id: string
  title: string
  body?: string | null
  link?: string | null
  tone?: 'info' | 'success' | 'error'
  /** Botão no aviso (ex.: "Desfazer"). */
  action?: { label: string; onClick: () => void }
  durationMs?: number
}

const TOAST_MS = 6000
const MAX_VISIBLE = 3

const ToastContext = createContext<(toast: Omit<Toast, 'id'> & { id?: string }) => void>(() => {})

/** Avisos rápidos no canto da tela. Use `useToast()` em qualquer lugar do site. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: string) => {
    setToasts((list) => list.filter((t) => t.id !== id))
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const push = useCallback(
    (toast: Omit<Toast, 'id'> & { id?: string }) => {
      const id = toast.id ?? crypto.randomUUID()
      setToasts((list) => (list.some((t) => t.id === id) ? list : [...list, { ...toast, id }].slice(-MAX_VISIBLE)))
      timers.current.set(id, setTimeout(() => dismiss(id), toast.durationMs ?? TOAST_MS))
    },
    [dismiss],
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach(clearTimeout)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

function ToastViewport({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  const navigate = useNavigate()
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:inset-x-auto md:right-6 md:bottom-6 md:items-end">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-xl ${
            t.tone === 'error' ? 'border-danger/40 bg-surface' : 'border-gold-500/50 bg-emerald-900 text-ivory'
          }`}
        >
          <Bell size={18} className={`mt-0.5 shrink-0 ${t.tone === 'error' ? 'text-danger' : 'text-gold-300'}`} aria-hidden />
          <button
            type="button"
            className="min-w-0 flex-1 text-left"
            onClick={() => {
              if (t.link) navigate(t.link)
              onDismiss(t.id)
            }}
          >
            <p className="font-semibold">{t.title}</p>
            {t.body && <p className={`mt-0.5 line-clamp-2 text-sm ${t.tone === 'error' ? 'text-ink-muted' : 'text-ivory/80'}`}>{t.body}</p>}
          </button>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action?.onClick()
                onDismiss(t.id)
              }}
              className={`-my-1 min-h-10 shrink-0 rounded-lg px-3 text-sm font-bold underline-offset-2 hover:underline ${t.tone === 'error' ? 'text-brand' : 'text-gold-300'}`}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" onClick={() => onDismiss(t.id)} className="-mr-1 shrink-0 rounded p-1 opacity-70 hover:opacity-100" aria-label="Fechar aviso">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}
