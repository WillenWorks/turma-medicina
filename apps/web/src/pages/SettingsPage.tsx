import { Bell, CalendarDays, Check, Monitor, Moon, Palette, Sun, Type } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { AGENDA_VIEW_LABELS, AGENDA_VIEWS, TEXT_SIZE_LABELS, TEXT_SIZES, THEME_LABELS, THEMES, type Preferences, type Theme } from '@turma/shared'
import { useMe, useRefreshMe } from '../auth/useMe'
import { FormError } from '../components/Dialog'
import { Segmented } from '../components/Segmented'
import { api } from '../lib/api'
import { usePreferences } from '../lib/preferences'

const THEME_ICONS: Record<Theme, typeof Sun> = { claro: Sun, escuro: Moon, auto: Monitor }

export function SettingsPage() {
  const { data: me } = useMe()
  const refresh = useRefreshMe()
  const { prefs, save } = usePreferences()
  const [savingEmail, setSavingEmail] = useState(false)
  const [emailError, setEmailError] = useState<unknown>(null)

  if (!me) return null

  const set = (patch: Partial<Preferences>) => save.mutate(patch)

  async function toggleEmail(enabled: boolean) {
    setSavingEmail(true)
    setEmailError(null)
    try {
      await api.post('/me/preferences', { notifyEmail: enabled })
      await refresh()
    } catch (err) {
      setEmailError(err)
    } finally {
      setSavingEmail(false)
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">Configurações</h1>
        <p aria-live="polite" className="flex min-h-6 items-center gap-1 text-sm text-ink-muted">
          {save.isPending ? 'Salvando…' : save.isSuccess ? (
            <>
              <Check size={16} aria-hidden /> Salvo
            </>
          ) : null}
        </p>
      </div>

      <section className="card space-y-4 p-4">
        <h2 className="flex items-center gap-2 text-xl">
          <Palette size={20} className="text-gold-700" aria-hidden /> Aparência
        </h2>
        <Segmented
          name="theme"
          legend="Tema"
          options={THEMES}
          value={prefs.theme}
          onChange={(theme) => set({ theme })}
          render={(t) => {
            const Icon = THEME_ICONS[t]
            return (
              <>
                <Icon size={16} aria-hidden /> {THEME_LABELS[t]}
              </>
            )
          }}
        />
        <p className="-mt-2 text-xs text-ink-muted">Automático segue o tema do celular ou computador.</p>
        <Segmented
          name="textSize"
          legend="Tamanho do texto"
          options={TEXT_SIZES}
          value={prefs.textSize}
          onChange={(textSize) => set({ textSize })}
          render={(s) => TEXT_SIZE_LABELS[s]}
        />
        <p className="flex items-start gap-2 rounded-lg bg-parchment/60 px-3 py-2 text-sm">
          <Type size={16} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden />
          Prévia: Prova de Anatomia — quinta-feira, 08:00, sala 204.
        </p>
        <FormError error={save.error} />
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="flex items-center gap-2 text-xl">
          <CalendarDays size={20} className="text-gold-700" aria-hidden /> Agenda
        </h2>
        <Segmented
          name="agendaView"
          legend="Visão padrão da agenda"
          options={AGENDA_VIEWS}
          value={prefs.agendaView}
          onChange={(agendaView) => set({ agendaView })}
          render={(v) => AGENDA_VIEW_LABELS[v]}
        />
        <p className="-mt-2 text-xs text-ink-muted">É a visão que abre ao entrar na Agenda. Lá você ainda pode trocar a qualquer momento.</p>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-xl">
          <Bell size={20} className="text-gold-700" aria-hidden /> Notificações
        </h2>
        <label className="mt-2 flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-emerald-700"
            checked={me.user.notifyEmail}
            disabled={savingEmail}
            onChange={(e) => void toggleEmail(e.target.checked)}
          />
          <span>
            <span className="font-semibold">Receber avisos importantes por e-mail</span>
            <span className="block text-sm text-ink-muted">
              Provas novas, lembretes de prova, aulas canceladas e avisos da liderança. No site você recebe tudo sempre.
            </span>
          </span>
        </label>
        <FormError error={emailError} />
      </section>

      <Link to="/mais" className="btn-ghost">Voltar para Mais</Link>
    </div>
  )
}
