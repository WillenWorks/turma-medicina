import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Pencil, Phone, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  canPublish,
  formatWhatsapp,
  type DisciplineResponse,
  type GroupResponse,
  type ProfessorResponse,
  type ProfessorTitle,
} from '@turma/shared'
import { useMe } from '../auth/useMe'
import { Dialog, FormError } from '../components/Dialog'
import { ProfessorContactButtons, useProfessors } from '../components/ProfessorContact'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** Professores da turma, seus contatos e disciplinas (spec 0021). Liderança e admin editam aqui. */
export function ProfessorsPage() {
  const { data: me } = useMe()
  const canManage = me ? canPublish(me.user.role) : false
  const q = useProfessors()
  const [params] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [editing, setEditing] = useState<ProfessorResponse | 'new' | null>(null)

  const list = useMemo(() => {
    const term = fold(search.trim())
    if (!term) return q.data ?? []
    return (q.data ?? []).filter((p) => fold([p.name, ...p.disciplines.map((d) => `${d.disciplineName} ${d.shortName}`)].join(' ')).includes(term))
  }, [q.data, search])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-3xl md:text-4xl">Professores</h1>
          <p className="text-ink-muted">Contatos e disciplinas. O WhatsApp e o e-mail já abrem com uma mensagem pronta, que você revisa antes de enviar.</p>
        </div>
        {canManage && (
          <button type="button" onClick={() => setEditing('new')} className="btn-primary">
            <Plus size={18} aria-hidden /> Professor
          </button>
        )}
      </div>

      <label className="relative block max-w-md">
        <span className="sr-only">Buscar professor ou disciplina</span>
        <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome ou disciplina" className="field pl-10" />
      </label>

      {q.isLoading && <Skeleton lines={6} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && list.length === 0 && <EmptyState title="Nenhum professor encontrado" />}

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => (
          <li key={p.id}>
            <ProfessorCard professor={p} canManage={canManage} onEdit={() => setEditing(p)} />
          </li>
        ))}
      </ul>

      {editing && <ProfessorFormDialog professor={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ProfessorCard({ professor: p, canManage, onEdit }: { professor: ProfessorResponse; canManage: boolean; onEdit: () => void }) {
  // Disciplinas distintas (o mesmo professor pode estar em várias, às vezes por turma).
  const subjects = [...new Map(p.disciplines.map((d) => [d.disciplineId, d])).values()]
  const [about, setAbout] = useState(subjects[0]?.disciplineId ?? '')
  const aboutName = subjects.find((d) => d.disciplineId === about)?.disciplineName ?? null
  const hasContact = Boolean(p.whatsapp || p.emails.length)

  return (
    <article className="card flex h-full flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-xl leading-snug">{p.name}</h2>
        {canManage && (
          <button type="button" onClick={onEdit} className="btn-ghost -mr-2 px-2" aria-label={`Editar ${p.name}`}>
            <Pencil size={18} aria-hidden />
          </button>
        )}
      </div>

      {p.disciplines.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {p.disciplines.map((d) => (
            <li key={`${d.disciplineId}-${d.groupId ?? ''}`}>
              <Link
                to={`/disciplina?id=${d.disciplineId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-sm hover:bg-teal-100/60"
              >
                <span className="size-2.5 rounded-full" style={{ backgroundColor: d.color }} aria-hidden />
                {d.shortName}
                {d.groupCode && <span className="text-xs font-semibold text-brand">({d.groupCode})</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">Sem disciplina vinculada.</p>
      )}

      <dl className="space-y-1 text-sm">
        {p.emails.map((e) => (
          <div key={e} className="flex items-center gap-2">
            <dt className="sr-only">E-mail</dt>
            <Mail size={15} aria-hidden className="shrink-0 text-ink-muted" />
            <dd className="break-all">{e}</dd>
          </div>
        ))}
        {p.whatsapp && (
          <div className="flex items-center gap-2">
            <dt className="sr-only">WhatsApp</dt>
            <Phone size={15} aria-hidden className="shrink-0 text-ink-muted" />
            <dd>{formatWhatsapp(p.whatsapp)}</dd>
          </div>
        )}
        {!hasContact && <p className="text-ink-muted">Contato ainda não cadastrado.</p>}
      </dl>

      {hasContact && (
        <div className="mt-auto space-y-2 border-t border-line pt-3">
          {subjects.length > 1 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="shrink-0 text-ink-muted">Sobre</span>
              <select value={about} onChange={(e) => setAbout(e.target.value)} className="field min-h-9 py-1 text-sm">
                {subjects.map((d) => (
                  <option key={d.disciplineId} value={d.disciplineId}>{d.shortName}</option>
                ))}
              </select>
            </label>
          )}
          <ProfessorContactButtons professor={p} disciplineName={aboutName} compact />
        </div>
      )}
    </article>
  )
}

function ProfessorFormDialog({ professor, onClose }: { professor: ProfessorResponse | null; onClose: () => void }) {
  const qc = useQueryClient()
  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const [title, setTitle] = useState<ProfessorTitle>(professor?.title ?? 'professor')
  // Vínculos: disciplina → turmas ('' = a disciplina toda).
  const [links, setLinks] = useState<Map<string, string[]>>(() => {
    const m = new Map<string, string[]>()
    for (const d of professor?.disciplines ?? []) m.set(d.disciplineId, [...(m.get(d.disciplineId) ?? []), d.groupId ?? ''])
    return m
  })
  const [confirmDelete, setConfirmDelete] = useState(false)

  const refresh = async () => {
    await Promise.all(['professors', 'disciplines', 'discipline', 'session'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
  }

  const save = useMutation({
    mutationFn: async (body: { name: string; title: ProfessorTitle; emails: string[]; whatsapp: string | null }) => {
      const { id } = professor
        ? await api.post<{ id: string }>('/professors/update', body, { id: professor.id })
        : await api.post<{ id: string }>('/professors/create', body)
      const wanted = [...links.entries()].flatMap(([disciplineId, gs]) => gs.map((g) => ({ disciplineId, groupId: g || null })))
      await api.post('/professors/disciplines/set', { links: wanted }, { id })
    },
    onSuccess: async () => {
      await refresh()
      onClose()
    },
  })

  const remove = useMutation({
    mutationFn: () => api.post('/professors/delete', {}, { id: professor?.id ?? '' }),
    onSuccess: async () => {
      await refresh()
      onClose()
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const emails = String(f.get('emails') ?? '')
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    save.mutate({ name: String(f.get('name') ?? ''), title, emails, whatsapp: String(f.get('whatsapp') ?? '') || null })
  }

  function toggle(disciplineId: string, on: boolean) {
    const m = new Map(links)
    if (on) m.set(disciplineId, [''])
    else m.delete(disciplineId)
    setLinks(m)
  }

  /** "Todas" zera a escolha; uma turma liga/desliga e pode haver várias (ex.: A1 e B1). */
  function toggleGroup(disciplineId: string, groupId: string) {
    const cur = (links.get(disciplineId) ?? []).filter(Boolean)
    const next = groupId === '' ? [] : cur.includes(groupId) ? cur.filter((g) => g !== groupId) : [...cur, groupId]
    setLinks(new Map(links).set(disciplineId, next.length ? next : ['']))
  }

  const groupOptions = groups.data?.filter((g) => g.kind !== 'periodo') ?? []

  return (
    <Dialog open onClose={onClose} title={professor ? 'Editar professor' : 'Novo professor'}>
      <form onSubmit={submit} className="grid gap-3">
        <div>
          <label className="label" htmlFor="pf-name">Nome completo</label>
          <input id="pf-name" name="name" required minLength={3} maxLength={160} defaultValue={professor?.name ?? ''} className="field" />
        </div>
        <fieldset>
          <legend className="label">Tratamento na mensagem</legend>
          <div className="flex gap-4">
            {(['professor', 'professora'] as const).map((t) => (
              <label key={t} className="flex items-center gap-2">
                <input type="radio" name="title" checked={title === t} onChange={() => setTitle(t)} /> {t === 'professor' ? 'Professor' : 'Professora'}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="pf-emails">E-mails</label>
          <textarea id="pf-emails" name="emails" rows={2} defaultValue={professor?.emails.join('\n') ?? ''} className="field" placeholder="Um por linha" />
          <p className="mt-1 text-xs text-ink-muted">Pode ter mais de um. Prefira o institucional.</p>
        </div>
        <div>
          <label className="label" htmlFor="pf-wa">WhatsApp</label>
          <input
            id="pf-wa"
            name="whatsapp"
            inputMode="tel"
            maxLength={30}
            defaultValue={professor?.whatsapp ? formatWhatsapp(professor.whatsapp) : ''}
            placeholder="(49) 99999-1234"
            className="field"
          />
          <p className="mt-1 text-xs text-ink-muted">Só cadastre um número que o professor divulgou para a turma.</p>
        </div>

        <fieldset className="rounded-lg border border-line p-3">
          <legend className="label px-1">Disciplinas</legend>
          {disciplines.isLoading && <Skeleton lines={3} />}
          <ul className="space-y-2">
            {disciplines.data?.map((d) => {
              const on = links.has(d.id)
              const gs = links.get(d.id) ?? []
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <label className="flex min-h-9 flex-1 items-center gap-2">
                    <input type="checkbox" checked={on} onChange={(e) => toggle(d.id, e.target.checked)} />
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} aria-hidden />
                    {d.shortName}
                  </label>
                  {on && (
                    <div className="flex w-full flex-wrap gap-1 pl-6" role="group" aria-label={`Turmas em ${d.shortName}`}>
                      {[{ id: '', code: 'Todas' }, ...groupOptions].map((g) => {
                        const active = g.id === '' ? gs.length === 0 || gs.includes('') : gs.includes(g.id)
                        return (
                          <button
                            key={g.id || 'todas'}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleGroup(d.id, g.id)}
                            className={`rounded-full border px-2.5 text-xs leading-6 font-semibold ${active ? 'border-brand bg-brand text-ivory' : 'border-line text-ink-muted'}`}
                          >
                            {g.code}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>

        <FormError error={save.error ?? remove.error} />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {professor &&
            (confirmDelete ? (
              <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="btn-ghost mr-auto text-danger">
                <Trash2 size={16} aria-hidden /> Confirmar remoção
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="btn-ghost mr-auto text-danger">
                <Trash2 size={16} aria-hidden /> Remover
              </button>
            ))}
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialog>
  )
}
