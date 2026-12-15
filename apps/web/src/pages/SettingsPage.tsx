import { Bell, BookOpenCheck, FileLock2, CalendarDays, Check, Monitor, Moon, Palette, ShieldCheck, Sun, Type } from 'lucide-react'
import { Link } from 'react-router'
import { AGENDA_VIEW_LABELS, AGENDA_VIEWS, REVIEW_STEP_LABELS, REVIEW_STEPS, TEXT_SIZE_LABELS, TEXT_SIZES, THEME_LABELS, THEMES, type Preferences, type Theme } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { FormError } from '../components/Dialog'
import { NotificationSettings } from '../components/NotificationSettings'
import { SecuritySettings } from '../components/SecuritySettings'
import { MyDataSettings } from '../components/MyDataSettings'
import { Segmented } from '../components/Segmented'
import { usePreferences } from '../lib/preferences'

const THEME_ICONS: Record<Theme, typeof Sun> = { claro: Sun, escuro: Moon, auto: Monitor }

export function SettingsPage() {
  const { data: me } = useMe()
  const { prefs, save } = usePreferences()
  if (!me) return null

  const set = (patch: Partial<Preferences>) => save.mutate(patch)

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
          <BookOpenCheck size={20} className="text-gold-700" aria-hidden /> Estudo
        </h2>
        <label className="mt-3 flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-emerald-700"
            checked={prefs.study.reviews}
            onChange={(e) => set({ study: { ...prefs.study, reviews: e.target.checked } })}
          />
          <span>
            Sugerir revisões em Hoje
            <span className="block text-sm text-ink-muted">Lembra de rever cada aula alguns dias depois dela, com o resumo do diário.</span>
          </span>
        </label>
        <fieldset className="mt-1 flex flex-wrap gap-x-6 pl-8" disabled={!prefs.study.reviews}>
          <legend className="sr-only">Quando revisar</legend>
          {REVIEW_STEPS.map((step) => (
            <label key={step} className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                className="size-5 accent-emerald-700"
                checked={prefs.study.steps.includes(step)}
                onChange={(e) =>
                  set({ study: { ...prefs.study, steps: REVIEW_STEPS.filter((s) => (s === step ? e.target.checked : prefs.study.steps.includes(s))) } })
                }
              />
              {REVIEW_STEP_LABELS[step]} depois
            </label>
          ))}
        </fieldset>
      </section>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-xl">
          <Bell size={20} className="text-gold-700" aria-hidden /> Notificações
        </h2>
        <NotificationSettings />
      </section>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-xl">
          <ShieldCheck size={20} className="text-gold-700" aria-hidden /> Segurança
        </h2>
        <SecuritySettings />
      </section>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-xl">
          <FileLock2 size={20} className="text-gold-700" aria-hidden /> Seus dados
        </h2>
        <MyDataSettings />
      </section>

      <Link to="/mais" className="btn-ghost">Voltar para Mais</Link>
    </div>
  )
}
