import { useQuery } from '@tanstack/react-query'
import { Layers } from 'lucide-react'
import { Link } from 'react-router'
import { canPublish, type GroupResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { titleCase } from '../lib/format'
import { RoleBadge } from '../components/RoleBadge'

export function GroupsPage() {
  const { data: me } = useMe()
  const q = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const mine = new Set(me?.student?.groups.map((g) => g.id))
  const turmas = q.data?.filter((g) => g.kind === 'turma') ?? []
  const divisions = q.data?.filter((g) => g.kind === 'divisao') ?? []

  return (
    <div>
      <h1 className="mb-1 text-3xl md:text-4xl">Turma</h1>
      <p className="mb-6 text-ink-muted">
        A turma se divide em A e B; algumas disciplinas (Habilidades Clínicas, Integração de Saberes) usam as subturmas.
      </p>
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      <div className="grid gap-6 lg:grid-cols-2">
        {turmas.map((t) => (
          <section key={t.id} aria-labelledby={`g-${t.id}`} className="card p-4">
            <h2 id={`g-${t.id}`} className="flex items-baseline justify-between text-2xl">
              {t.name}
              <span className="font-sans text-sm font-semibold text-ink-muted">{t.members.length} alunos</span>
            </h2>
            <div className="mt-3 grid items-start gap-3 sm:grid-cols-2">
              {q.data
                ?.filter((s) => s.parentId === t.id)
                .map((s) => (
                  <details key={s.id} open={mine.has(s.id)} className={`rounded-lg border p-3 ${mine.has(s.id) ? 'border-gold-500 bg-gold-100/40' : 'border-line'}`}>
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-brand-strong">
                      {s.code} {mine.has(s.id) && <span className="text-xs text-gold-700">sua subturma</span>}
                      <span className="text-sm text-ink-muted">{s.members.length}</span>
                    </summary>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">
                      {s.members.map((m) => (
                        <li key={m.nome}>
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {titleCase(m.nome)} <RoleBadge role={m.role} />
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
            </div>
          </section>
        ))}
      </div>

      {(divisions.length > 0 || (me && canPublish(me.user.role))) && (
        <section aria-labelledby="divisoes" className="mt-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="divisoes" className="text-2xl">Divisões</h2>
            {me && canPublish(me.user.role) && (
              <Link to="/turma/divisoes" className="btn-ghost border border-line text-sm">
                <Layers size={16} aria-hidden /> Organizar divisões
              </Link>
            )}
          </div>
          <p className="mb-3 text-sm text-ink-muted">Divisões montadas pela liderança, como o inglês por nível.</p>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            {divisions.map((d) => (
              <details key={d.id} open={mine.has(d.id)} className={`card p-3 ${mine.has(d.id) ? 'ring-2 ring-gold-500' : ''}`}>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-brand-strong">
                  <span>
                    {d.name} {mine.has(d.id) && <span className="text-xs text-gold-700">sua divisão</span>}
                  </span>
                  <span className="text-sm text-ink-muted">{d.members.length}</span>
                </summary>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">
                  {d.members.map((m) => (
                    <li key={m.nome}>{titleCase(m.nome)}</li>
                  ))}
                </ol>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
