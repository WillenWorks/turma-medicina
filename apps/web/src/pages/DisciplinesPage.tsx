import { useQuery } from '@tanstack/react-query'
import type { DisciplineResponse } from '@turma/shared'
import { Link } from 'react-router'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'

export function DisciplinesPage() {
  const q = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })

  return (
    <div>
      <h1 className="mb-1 text-3xl md:text-4xl">Disciplinas</h1>
      <p className="mb-6 text-ink-muted">1º período · 2026/2</p>
      {q.isLoading && <Skeleton lines={6} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {q.data?.map((d) => (
          <li key={d.id}>
            <Link to={`/disciplina?id=${d.id}`} className="card block h-full overflow-hidden transition-transform hover:-translate-y-0.5">
            <div className="h-1.5" style={{ backgroundColor: d.color }} aria-hidden />
            <div className="p-4">
              <p className="text-xs font-bold tracking-wider text-ink-muted">{d.code}</p>
              <h2 className="mt-0.5 text-xl leading-snug">{d.name}</h2>
              <ul className="mt-3 space-y-1 text-sm">
                {d.professors.map((p) => (
                  <li key={`${p.name}-${p.groupCode}`} className="flex items-center justify-between gap-2">
                    <span>{p.name}</span>
                    {p.groupCode && <span className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-emerald-800">{p.groupCode}</span>}
                  </li>
                ))}
              </ul>
            </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
