import { useMutation } from '@tanstack/react-query'
import { Check, Copy, Download, Link2 } from 'lucide-react'
import { useState } from 'react'
import type { CalendarLinkResponse } from '@turma/shared'
import { api, apiUrl } from '../lib/api'
import { Dialog, FormError } from './Dialog'

export function ExportCalendarDialog({ onClose }: { onClose: () => void }) {
  const [verde, setVerde] = useState(false)
  const [copied, setCopied] = useState(false)
  const link = useMutation({ mutationFn: () => api.post<CalendarLinkResponse>('/calendar/link') })
  const suffix = verde ? '&verde=1' : ''
  const feedUrl = link.data ? `${link.data.url}${suffix}` : null
  const isLocal = feedUrl?.includes('localhost') ?? false

  async function copy() {
    if (!feedUrl) return
    await navigator.clipboard.writeText(feedUrl)
    setCopied(true)
  }

  return (
    <Dialog open onClose={onClose} title="Levar a agenda para o celular">
      <label className="mb-4 flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={verde} onChange={(e) => setVerde(e.target.checked)} className="size-5 accent-emerald-700" />
        Incluir os horários de Área Verde
      </label>

      <section className="rounded-lg border border-line p-4">
        <h3 className="font-sans font-bold text-brand-strong">1. Baixar arquivo (.ics)</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Suas aulas, provas, prazos de tarefas e compromissos dos próximos 4 meses. Abra o arquivo no celular ou importe no Google Agenda
          (Configurações → Importar e exportar). É uma cópia: mudanças posteriores não chegam.
        </p>
        <a href={`${apiUrl('/calendar/download').href}?x=1${suffix}`} className="btn-primary mt-3" download>
          <Download size={18} aria-hidden /> Baixar agenda
        </a>
      </section>

      <section className="mt-3 rounded-lg border border-line p-4">
        <h3 className="font-sans font-bold text-brand-strong">2. Assinar (atualiza sozinho)</h3>
        <p className="mt-1 text-sm text-ink-muted">
          No Google Agenda (computador): Outras agendas → <strong>+</strong> → Do URL → cole o link. O link é pessoal: quem tiver ele vê a sua agenda.
          Gerar um novo invalida o anterior.
        </p>
        {feedUrl ? (
          <div className="mt-3">
            <div className="flex gap-2">
              <input readOnly value={feedUrl} className="field font-mono text-xs" aria-label="Link da agenda" onFocus={(e) => e.target.select()} />
              <button type="button" onClick={() => void copy()} className="btn-ghost border border-line px-3" aria-label="Copiar link">
                {copied ? <Check size={18} /> : <Copy size={18} />}
              </button>
            </div>
            {isLocal && (
              <p className="mt-2 rounded-lg bg-gold-100 px-3 py-2 text-sm text-gold-700">
                O site ainda roda só neste computador: o Google não consegue acessar este link até o site ser publicado na internet. Por enquanto, use “Baixar agenda”.
              </p>
            )}
          </div>
        ) : (
          <button type="button" onClick={() => link.mutate()} disabled={link.isPending} className="btn-ghost mt-3 border border-line">
            <Link2 size={18} aria-hidden /> Gerar meu link
          </button>
        )}
        <FormError error={link.error} />
      </section>
    </Dialog>
  )
}
