import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Brasao } from '../components/Brasao'
import { useAuthOptions } from '../lib/cohort'

/** Ajuda e Privacidade abrem sem login (link na tela de entrada) e com login (Mais). */
export function PublicLayout({ children }: { children: ReactNode }) {
  const { cohort } = useAuthOptions()
  return (
    <div className="min-h-dvh bg-page">
      <header className="sticky top-0 z-10 bg-emerald-900 text-ivory shadow">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Brasao size={32} />
          <p className="font-display text-lg font-bold text-gold-300">{cohort.name}</p>
          <a href="/" className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-ivory/90 hover:bg-emerald-800">
            <ArrowLeft size={18} aria-hidden /> Voltar ao site
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  )
}
