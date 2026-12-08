import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BellRing, Mail, Moon, Smartphone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  EMAIL_MODE_LABELS,
  EMAIL_MODES,
  EXAM_REMINDERS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
  REMINDER_LABELS,
  TASK_REMINDERS,
  type EmailMode,
  type NotificationPreferences,
} from '@turma/shared'
import { api } from '../lib/api'
import { formatDayShort, localDateOf } from '../lib/dates'
import { usePreferences } from '../lib/preferences'
import { PUSH_DEVICES_KEY, usePushDevice, type PushState } from '../lib/push'
import { FormError } from './Dialog'

const PUSH_MESSAGES: Partial<Record<PushState, string>> = {
  'servidor-desligado': 'As notificações no celular ainda não foram ligadas no servidor. Por enquanto, os avisos chegam no site e por e-mail.',
  'sem-suporte': 'Este navegador não recebe notificações. No celular, use o Chrome (Android) ou o app instalado (iPhone).',
  'iphone-instalar': 'No iPhone, as notificações só funcionam no app instalado (iOS 16.4 ou mais novo): Mais → Instalar app, depois abra pelo ícone e volte aqui.',
  bloqueado: 'As notificações deste site estão bloqueadas no navegador. Libere em Configurações do navegador → Notificações e volte aqui.',
}

/** Configurações → Notificações (spec 0013). Cada mudança grava na hora. */
export function NotificationSettings() {
  const { prefs, save } = usePreferences()
  const n = prefs.notifications
  const set = (next: NotificationPreferences) => save.mutate({ notifications: next })

  const toggle = <T extends string>(list: T[], value: T, on: boolean, order: readonly T[]) =>
    order.filter((v) => (v === value ? on : list.includes(v)))

  return (
    <div className="space-y-6">
      <ThisDevice />

      <fieldset>
        <legend className="font-semibold">Por tipo de aviso</legend>
        <p className="mt-1 text-sm text-ink-muted">
          No site você recebe tudo, sempre. E-mail só chega quando quem publicou marcou “Enviar por e-mail”; “No resumo” junta no e-mail das 20:00.
        </p>
        <div className="mt-3 divide-y divide-line rounded-lg border border-line">
          <div className="hidden grid-cols-[1fr_9rem_5rem] gap-3 px-3 py-2 text-xs font-semibold tracking-wide text-ink-muted uppercase sm:grid">
            <span>Tipo</span>
            <span>E-mail</span>
            <span className="text-center">Celular</span>
          </div>
          {NOTIFICATION_CATEGORIES.map((c) => (
            <div key={c} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-3 py-2 sm:grid-cols-[1fr_9rem_5rem]">
              <span className="col-span-2 font-medium sm:col-span-1">{NOTIFICATION_CATEGORY_LABELS[c]}</span>
              <label className="flex items-center gap-2 text-sm">
                <Mail size={16} className="shrink-0 text-ink-muted sm:hidden" aria-hidden />
                <span className="sr-only">E-mail de {NOTIFICATION_CATEGORY_LABELS[c]}</span>
                <select
                  className="field min-h-10 py-1"
                  value={n.email[c]}
                  onChange={(e) => set({ ...n, email: { ...n.email, [c]: e.target.value as EmailMode } })}
                >
                  {EMAIL_MODES.map((m) => (
                    <option key={m} value={m}>
                      {EMAIL_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-10 items-center justify-end gap-2 text-sm sm:justify-center">
                <Smartphone size={16} className="text-ink-muted sm:hidden" aria-hidden />
                <span className="sm:sr-only">Celular</span>
                <input
                  type="checkbox"
                  className="size-5 accent-emerald-700"
                  checked={n.push[c]}
                  onChange={(e) => set({ ...n, push: { ...n.push, [c]: e.target.checked } })}
                  aria-label={`Notificação no celular: ${NOTIFICATION_CATEGORY_LABELS[c]}`}
                />
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="flex items-center gap-2 font-semibold">
          <Moon size={18} className="text-gold-700" aria-hidden /> Silêncio noturno
        </legend>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-emerald-700" checked={n.quiet.enabled} onChange={(e) => set({ ...n, quiet: { ...n.quiet, enabled: e.target.checked } })} />
          Não tocar o celular à noite
        </label>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Das</span>
          <TimeField key={`s${n.quiet.start}`} label="Início do silêncio" value={n.quiet.start} disabled={!n.quiet.enabled} onSave={(start) => set({ ...n, quiet: { ...n.quiet, start } })} />
          <span>às</span>
          <TimeField key={`e${n.quiet.end}`} label="Fim do silêncio" value={n.quiet.end} disabled={!n.quiet.enabled} onSave={(end) => set({ ...n, quiet: { ...n.quiet, end } })} />
          <span className="text-ink-muted">(horário de Brasília)</span>
        </div>
        <p className="text-xs text-ink-muted">Os avisos dessa hora chegam ao celular quando o silêncio acaba. E-mail e site não mudam.</p>
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="font-semibold">Lembretes de provas e trabalhos</legend>
        {EXAM_REMINDERS.map((r) => (
          <label key={r} className="flex min-h-10 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-emerald-700"
              checked={n.reminders.exam.includes(r)}
              onChange={(e) => set({ ...n, reminders: { ...n.reminders, exam: toggle(n.reminders.exam, r, e.target.checked, EXAM_REMINDERS) } })}
            />
            {REMINDER_LABELS[r]}
          </label>
        ))}
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="font-semibold">Lembretes de tarefas</legend>
        {TASK_REMINDERS.map((r) => (
          <label key={r} className="flex min-h-10 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-emerald-700"
              checked={n.reminders.task.includes(r)}
              onChange={(e) => set({ ...n, reminders: { ...n.reminders, task: toggle(n.reminders.task, r, e.target.checked, TASK_REMINDERS) } })}
            />
            {r === 'manha' ? 'Na manhã do dia do prazo (07:00)' : REMINDER_LABELS[r]}
          </label>
        ))}
        <p className="text-xs text-ink-muted">Quem já marcou a tarefa como feita não recebe o lembrete.</p>
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="font-semibold">Resumo diário (20:00)</legend>
        <label className="flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-emerald-700"
            checked={n.digest.tomorrow}
            onChange={(e) => set({ ...n, digest: { ...n.digest, tomorrow: e.target.checked } })}
          />
          <span>
            Resumo de amanhã
            <span className="block text-sm text-ink-muted">“Amanhã (qua 09/12): 3 aulas · Prova de Anatomia 08:00 · Tarefa X vence 23:59”</span>
          </span>
        </label>
        <div className="flex flex-wrap gap-x-6 pl-8">
          <label className="flex min-h-10 items-center gap-2">
            <input type="checkbox" className="size-5 accent-emerald-700" disabled={!n.digest.tomorrow} checked={n.digest.email} onChange={(e) => set({ ...n, digest: { ...n.digest, email: e.target.checked } })} />
            por e-mail
          </label>
          <label className="flex min-h-10 items-center gap-2">
            <input type="checkbox" className="size-5 accent-emerald-700" disabled={!n.digest.tomorrow} checked={n.digest.push} onChange={(e) => set({ ...n, digest: { ...n.digest, push: e.target.checked } })} />
            no celular
          </label>
        </div>
      </fieldset>
      <FormError error={save.error} />
    </div>
  )
}

/** Hora gravada ao sair do campo (cada tecla no relógio do celular não vira uma gravação). */
function TimeField({ label, value, disabled, onSave }: { label: string; value: string; disabled: boolean; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <input
      type="time"
      aria-label={label}
      className="field min-h-10 w-28 py-1"
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft && draft !== value && onSave(draft)}
    />
  )
}

function ThisDevice() {
  const qc = useQueryClient()
  const push = usePushDevice()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const test = useMutation({ mutationFn: () => api.post('/push/test') })
  const remove = useMutation({
    mutationFn: (id: string) => api.post('/push/devices/delete', undefined, { id }),
    onSettled: () => qc.invalidateQueries({ queryKey: PUSH_DEVICES_KEY }),
  })

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const message = PUSH_MESSAGES[push.state]
  const devices = push.devices.data ?? []

  return (
    <section className="rounded-lg bg-parchment/60 p-3" aria-labelledby="push-title">
      <h3 id="push-title" className="flex items-center gap-2 font-sans text-base font-semibold">
        <BellRing size={18} className="text-gold-700" aria-hidden /> Notificações no celular
      </h3>
      {push.state === 'carregando' && <p className="mt-1 text-sm text-ink-muted">Verificando este aparelho…</p>}
      {message && <p className="mt-1 text-sm">{message}</p>}
      {push.state === 'desativado' && (
        <>
          <p className="mt-1 text-sm text-ink-muted">Receba provas, mudanças de aula e lembretes mesmo com o site fechado.</p>
          <button type="button" disabled={busy} onClick={() => void run(push.enable)} className="btn-primary mt-3">
            <BellRing size={18} aria-hidden /> {busy ? 'Ativando…' : 'Ativar neste aparelho'}
          </button>
        </>
      )}
      {push.state === 'ativado' && (
        <>
          <p className="mt-1 text-sm font-semibold text-emerald-700 dark:text-teal-300">✔ Ativadas neste aparelho.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={test.isPending} onClick={() => test.mutate()} className="btn-ghost border border-line">
              {test.isPending ? 'Enviando…' : test.isSuccess ? 'Enviada ✔' : 'Enviar notificação de teste'}
            </button>
            <button type="button" disabled={busy} onClick={() => void run(push.disable)} className="btn-ghost">
              Desativar neste aparelho
            </button>
          </div>
        </>
      )}
      <FormError error={error ?? test.error ?? remove.error} />

      {devices.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Aparelhos ativados</p>
          <ul className="mt-1 divide-y divide-line">
            {devices.map((d) => (
              <li key={d.id} className="flex min-h-11 items-center gap-2 text-sm">
                <Smartphone size={16} className="shrink-0 text-ink-muted" aria-hidden />
                <span className="min-w-0 flex-1">
                  {d.deviceName}
                  {d.id === push.thisDevice && <span className="ml-1 text-ink-muted">(este)</span>}
                  <span className="block text-xs text-ink-muted">desde {formatDayShort(localDateOf(d.createdAt)).day}</span>
                </span>
                <button
                  type="button"
                  onClick={() => (d.id === push.thisDevice ? void run(push.disable) : remove.mutate(d.id))}
                  className="btn-ghost min-h-9 px-2 text-danger"
                  aria-label={`Remover ${d.deviceName}`}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
