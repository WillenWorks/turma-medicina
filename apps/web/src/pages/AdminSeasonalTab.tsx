import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APP_TIMEZONE, localToUtc, SEASONAL_BODY_MAX, SEASONAL_THEME_LABELS, SEASONAL_THEMES, type SeasonalMessageResponse, type SeasonalTheme } from '@turma/shared'
import { BellRing, CalendarClock, Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dialog, FormError } from '../components/Dialog'
import { SeasonalMessageDialog } from '../components/Seasonal'
import { Segmented } from '../components/Segmented'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { formatTime, localDateOf } from '../lib/dates'
import { SEASONAL_TEMPLATES, SITE_SETTINGS_KEY, templatePublishAt, useSiteSettings } from '../lib/seasonal'

const LIST_KEY = ['admin', 'seasonal-messages'] as const

function whenLabel(iso: string) {
  const d = new Date(iso)
  const day = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIMEZONE, weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d).replace('.,', ',')
  return `${day}, ${formatTime(iso)}`
}

type Draft = { id?: string; title: string; body: string; date: string; time: string; showModal: boolean; sendEmail: boolean }

function draftFrom(m: Pick<SeasonalMessageResponse, 'title' | 'body' | 'publishAt' | 'showModal' | 'sendEmail'> & { id?: string }): Draft {
  return { id: m.id, title: m.title, body: m.body, date: localDateOf(m.publishAt), time: formatTime(m.publishAt), showModal: m.showModal, sendEmail: m.sendEmail }
}

/** Admin → Datas especiais (spec 0032): tema sazonal e mensagens programadas. */
export function SeasonalTab() {
  const qc = useQueryClient()
  const settings = useSiteSettings()
  const list = useQuery({ queryKey: LIST_KEY, queryFn: () => api.get<SeasonalMessageResponse[]>('/admin/seasonal-messages') })
  const [editing, setEditing] = useState<Draft | null>(null)
  const [preview, setPreview] = useState<{ title: string; body: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const saveTheme = useMutation({
    mutationFn: (seasonalTheme: SeasonalTheme) => api.post('/admin/site-settings', { seasonalTheme }),
    onSettled: () => qc.invalidateQueries({ queryKey: SITE_SETTINGS_KEY }),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.post('/admin/seasonal-messages/delete', undefined, { id }),
    onSettled: () => qc.invalidateQueries({ queryKey: LIST_KEY }),
  })
  const testPush = useMutation({
    mutationFn: (id: string) => api.post('/admin/seasonal-messages/preview-push', undefined, { id }),
    onSuccess: () => setNotice('Prévia enviada só para os seus aparelhos.'),
  })

  const theme = saveTheme.isPending ? saveTheme.variables : (settings.data?.seasonalTheme ?? 'off')

  return (
    <div className="space-y-6">
      <section className="card space-y-3 p-4">
        <h2 className="text-xl">Tema do site</h2>
        <p className="text-sm text-ink-muted">
          Enfeite para toda a turma, nos modos claro e escuro: neve caindo de leve e neve em cima da logo. Não bloqueia toques e some para quem pediu ao celular para reduzir movimento.
        </p>
        <div className="max-w-sm">
          <Segmented name="seasonal-theme" legend="Tema" hideLegend options={SEASONAL_THEMES} value={theme} onChange={(v) => saveTheme.mutate(v)} render={(v) => SEASONAL_THEME_LABELS[v]} />
        </div>
        <FormError error={saveTheme.error} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl">Mensagens programadas</h2>
          <div className="flex flex-wrap gap-2">
            {SEASONAL_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="btn-ghost text-sm"
                onClick={() => setEditing(draftFrom({ title: t.title, body: t.body, publishAt: templatePublishAt(t), showModal: true, sendEmail: false }))}
              >
                <Plus size={16} aria-hidden /> Modelo: {t.label}
              </button>
            ))}
            <button
              type="button"
              className="btn-primary text-sm"
              onClick={() => setEditing({ title: '', body: '', date: localDateOf(new Date(Date.now() + 86_400_000).toISOString()), time: '12:00', showModal: true, sendEmail: false })}
            >
              <Plus size={16} aria-hidden /> Nova
            </button>
          </div>
        </div>
        <p className="text-sm text-ink-muted">
          No horário marcado (Brasília), a mensagem vira um aviso para a turma toda: aparece no sino e em Avisos, vai como notificação para quem ativou no celular e abre uma vez como janela em cada aparelho. Depois de sair, não dá mais para editar.
        </p>
        {notice && <p className="rounded-lg bg-teal-100 px-3 py-2 text-sm font-semibold text-brand">{notice}</p>}
        <FormError error={remove.error ?? testPush.error} />
        {list.isLoading && <Skeleton />}
        {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
        {list.data?.length === 0 && (
          <EmptyState title="Nenhuma mensagem programada" icon={<CalendarClock size={28} />}>
            Use um modelo (Natal, Ano Novo) ou crie uma nova.
          </EmptyState>
        )}
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.data?.map((m) => (
            <li key={m.id} className="card space-y-2 p-4">
              <p className="font-semibold">{m.title}</p>
              <p className={`text-sm font-semibold ${m.publishedAt ? 'text-ink-muted' : 'text-gold-700'}`}>
                {m.publishedAt ? `Publicada em ${whenLabel(m.publishedAt)}` : `Programada para ${whenLabel(m.publishAt)}`}
              </p>
              <p className="line-clamp-3 text-sm whitespace-pre-line text-ink-muted">{m.body}</p>
              <p className="text-xs text-ink-muted">
                {m.showModal ? 'Abre como janela uma vez' : 'Sem janela'} · {m.sendEmail ? 'com e-mail' : 'sem e-mail'} · sino e celular
              </p>
              <div className="flex flex-wrap gap-1">
                <button type="button" className="btn-ghost px-2 text-sm" onClick={() => setPreview(m)}>
                  <Eye size={16} aria-hidden /> Ver janela
                </button>
                <button type="button" className="btn-ghost px-2 text-sm" disabled={testPush.isPending} onClick={() => testPush.mutate(m.id)}>
                  <BellRing size={16} aria-hidden /> Testar no meu celular
                </button>
                {!m.publishedAt && (
                  <>
                    <button type="button" className="btn-ghost px-2 text-sm" onClick={() => setEditing(draftFrom(m))}>
                      <Pencil size={16} aria-hidden /> Editar
                    </button>
                    <button type="button" className="btn-ghost px-2 text-sm text-danger" disabled={remove.isPending} onClick={() => remove.mutate(m.id)}>
                      <Trash2 size={16} aria-hidden /> Cancelar envio
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {editing && <MessageForm draft={editing} onClose={() => setEditing(null)} onPreview={setPreview} />}
      <SeasonalMessageDialog open={preview !== null} message={preview ?? { title: '', body: '' }} onClose={() => setPreview(null)} />
    </div>
  )
}

function MessageForm({ draft, onClose, onPreview }: { draft: Draft; onClose: () => void; onPreview: (m: { title: string; body: string }) => void }) {
  const qc = useQueryClient()
  const [d, setD] = useState(draft)
  const save = useMutation({
    mutationFn: () => {
      const body = { title: d.title, body: d.body, publishAt: localToUtc(d.date, d.time, APP_TIMEZONE).toISOString(), showModal: d.showModal, sendEmail: d.sendEmail }
      return d.id ? api.post('/admin/seasonal-messages/update', body, { id: d.id }) : api.post('/admin/seasonal-messages/create', body)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: LIST_KEY })
      onClose()
    },
  })
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }))

  return (
    <Dialog open onClose={onClose} title={d.id ? 'Editar mensagem' : 'Programar mensagem'}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <div>
          <label className="label" htmlFor="sm-title">Título</label>
          <input id="sm-title" className="field" value={d.title} maxLength={150} required onChange={(e) => set('title', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="sm-body">Mensagem</label>
          <textarea id="sm-body" className="field min-h-56 py-2" value={d.body} maxLength={SEASONAL_BODY_MAX} required onChange={(e) => set('body', e.target.value)} />
          <p className="mt-1 text-xs text-ink-muted">Parágrafos separados por linha em branco. O último parágrafo aparece como assinatura.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="sm-date">Dia</label>
            <input id="sm-date" type="date" className="field" value={d.date} required onChange={(e) => set('date', e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sm-time">Hora (Brasília)</label>
            <input id="sm-time" type="time" className="field" value={d.time} required onChange={(e) => set('time', e.target.value)} />
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={d.showModal} onChange={(e) => set('showModal', e.target.checked)} className="size-5 accent-emerald-700" />
          Abrir como janela uma vez em cada aparelho
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={d.sendEmail} onChange={(e) => set('sendEmail', e.target.checked)} className="size-5 accent-emerald-700" />
          Enviar também por e-mail
        </label>
        <FormError error={save.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => onPreview({ title: d.title, body: d.body })}>
            <Eye size={18} aria-hidden /> Ver janela
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {d.id ? 'Salvar' : 'Programar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
