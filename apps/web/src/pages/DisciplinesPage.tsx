import { useQuery } from '@tanstack/react-query'
import type { DisciplineResponse } from '@turma/shared'
import { ContactRound } from 'lucide-react'
import { Link } from 'react-router'
import { ProfessorContactById } from '../components/ProfessorContact'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'

export function DisciplinesPage() {
  const q = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-3xl md:text-4xl">Disciplinas</h1>
          <p className="text-ink-muted">1º período · 2026/2</p>
        </div>
        <Link to="/professores" className="btn-ghost border border-line text-sm">
          <ContactRound size={18} aria-hidden /> Contatos dos professores
        </Link>
      </div>
      {q.isLoading && <Skeleton lines={6} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {q.data?.map((d) => (
          <li key={d.id}>
            <article className="card h-full overflow-hidden transition-transform hover:-translate-y-0.5">
              <div className="h-1.5" style={{ backgroundColor: d.color }} aria-hidden />
              <div className="p-4">
                <Link to={`/disciplina?id=${d.id}`} className="block">
                  <p className="text-xs font-bold tracking-wider text-ink-muted">{d.code}</p>
                  <h2 className="mt-0.5 text-xl leading-snug hover:underline">{d.name}</h2>
                </Link>
                <ul className="mt-3 space-y-2 text-sm">
                  {d.professors.map((p) => (
                    <li key={`${p.id}-${p.groupCode}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span>{p.name}</span>
                        {p.groupCode && <span className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-brand">{p.groupCode}</span>}
                      </div>
                      <ProfessorContactById id={p.id} disciplineName={d.name} compact />
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  )
}
