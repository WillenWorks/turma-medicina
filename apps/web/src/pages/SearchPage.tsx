import { useQuery } from '@tanstack/react-query'
import { BookOpen, ContactRound, ExternalLink, FileText, GraduationCap, ListChecks, Search } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EVENT_TYPE_LABELS, MATERIAL_CATEGORY_LABELS, type SearchResponse } from '@turma/shared'
import { ErrorState, Skeleton } from '../components/States'
import { api, apiUrl } from '../lib/api'
import { formatDayShort, formatTime, localDateOf } from '../lib/dates'

const MIN_CHARS = 2
const DEBOUNCE_MS = 300

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function when(iso: string, allDay = false) {
  const { weekday, day } = formatDayShort(localDateOf(iso))
  return `${weekday} ${day}${allDay ? '' : ` · ${formatTime(iso)}`}`
}

function Group({ title, icon, count, children }: { title: string; icon: ReactNode; count: number; children: ReactNode }) {
  if (count === 0) return null
  return (
    <section aria-label={title}>
      <h2 className="mb-2 flex items-center gap-2 text-xl">
        {icon} {title} <span className="font-sans text-sm text-ink-muted">({count})</span>
      </h2>
      <ul className="card divide-y divide-line">{children}</ul>
    </section>
  )
}

const rowClass = 'flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-teal-100/50'
const Dot = ({ color }: { color: string | null }) => <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color ?? 'var(--color-line)' }} aria-hidden />

/** Busca em provas/eventos, tarefas, materiais e disciplinas (spec 0010). */
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), DEBOUNCE_MS)

  // O termo fica no endereço: voltar da prova/tarefa aberta mostra a mesma busca.
  useEffect(() => {
    setParams(q ? { q } : {}, { replace: true })
  }, [q, setParams])

  const search = useQuery({
    queryKey: ['search', q],
    queryFn: () => api.get<SearchResponse>('/search', { q }),
    enabled: q.length >= MIN_CHARS,
    placeholderData: (prev) => prev,
  })
  const r = search.data
  const total = r ? r.events.length + r.tasks.length + r.materials.length + r.disciplines.length + r.professors.length : 0

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-3xl md:text-4xl">Buscar</h1>
      <div className="relative mb-5">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" aria-hidden />
        <label htmlFor="busca" className="sr-only">Buscar provas, tarefas, materiais e disciplinas</label>
        <input
          id="busca"
          type="search"
          autoFocus
          enterKeyHint="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Prova, tarefa, material, disciplina…"
          className="field pl-10 text-base"
        />
      </div>

      {q.length < MIN_CHARS && <p className="text-ink-muted">Digite pelo menos {MIN_CHARS} letras. Acentos e maiúsculas não importam.</p>}
      {q.length >= MIN_CHARS && search.isLoading && <Skeleton lines={3} />}
      {search.isError && <ErrorState error={search.error} onRetry={() => void search.refetch()} />}
      {r && q.length >= MIN_CHARS && (
        <div className={`space-y-6 ${search.isPlaceholderData ? 'opacity-60' : ''}`} aria-live="polite">
          {total === 0 && <p className="text-ink-muted">Nada encontrado para “{r.query}”.</p>}

          <Group title="Disciplinas" icon={<BookOpen size={20} className="text-gold-700" aria-hidden />} count={r.disciplines.length}>
            {r.disciplines.map((d) => (
              <li key={d.id}>
                <Link to={`/disciplina?id=${d.id}`} className={rowClass}>
                  <Dot color={d.color} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
                  <span className="text-xs text-ink-muted">{d.code}</span>
                </Link>
              </li>
            ))}
          </Group>

          <Group title="Professores" icon={<ContactRound size={20} className="text-gold-700" aria-hidden />} count={r.professors.length}>
            {r.professors.map((p) => (
              <li key={p.id}>
                <Link to={`/professores?q=${encodeURIComponent(p.name)}`} className={rowClass}>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                  <span className="text-xs text-ink-muted">contatos</span>
                </Link>
              </li>
            ))}
          </Group>

          <Group title="Provas e eventos" icon={<GraduationCap size={20} className="text-gold-700" aria-hidden />} count={r.events.length}>
            {r.events.map((e) => (
              <li key={e.id}>
                <Link to={`/agenda?visao=dia&data=${localDateOf(e.startsAt)}`} className={rowClass}>
                  <Dot color={e.color} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.title}</span>
                    <span className="text-xs text-ink-muted">
                      {EVENT_TYPE_LABELS[e.type]}
                      {e.disciplineShortName ? ` · ${e.disciplineShortName}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-brand first-letter:uppercase">{when(e.startsAt, e.allDay)}</span>
                </Link>
              </li>
            ))}
          </Group>

          <Group title="Tarefas" icon={<ListChecks size={20} className="text-gold-700" aria-hidden />} count={r.tasks.length}>
            {r.tasks.map((t) => (
              <li key={t.id}>
                <Link to={`/tarefas?filtro=todas&tarefa=${t.id}`} className={rowClass}>
                  <Dot color={t.color} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.title}</span>
                    {t.disciplineShortName && <span className="text-xs text-ink-muted">{t.disciplineShortName}</span>}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-brand first-letter:uppercase">{t.dueAt ? when(t.dueAt) : 'sem prazo'}</span>
                </Link>
              </li>
            ))}
          </Group>

          <Group title="Materiais" icon={<FileText size={20} className="text-gold-700" aria-hidden />} count={r.materials.length}>
            {r.materials.map((m) => (
              <li key={m.id}>
                <a href={m.kind === 'file' ? apiUrl(`materials/open?id=${m.id}`).toString() : (m.url ?? '#')} target="_blank" rel="noreferrer noopener" className={rowClass}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.title}</span>
                    <span className="text-xs text-ink-muted">
                      {MATERIAL_CATEGORY_LABELS[m.category]}
                      {m.disciplineShortName ? ` · ${m.disciplineShortName}` : ''}
                    </span>
                  </span>
                  <ExternalLink size={16} className="shrink-0 text-ink-muted" aria-hidden />
                </a>
              </li>
            ))}
          </Group>
        </div>
      )}
    </div>
  )
}
