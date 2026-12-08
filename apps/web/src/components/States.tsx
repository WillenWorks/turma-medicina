import type { ReactNode } from 'react'

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-[var(--radius-card)] bg-parchment" />
      ))}
    </div>
  )
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-gold-300 bg-gold-100/40 px-5 py-8 text-center">
      {icon && <div className="mx-auto mb-3 flex justify-center text-gold-700">{icon}</div>}
      <p className="font-semibold text-brand-strong">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Não foi possível carregar.'
  return (
    <div role="alert" className="rounded-[var(--radius-card)] border border-danger/30 bg-danger/5 px-5 py-4 text-sm">
      <p className="font-semibold text-danger">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost mt-2 -ml-4">
          Tentar de novo
        </button>
      )}
    </div>
  )
}
