import { useQuery } from '@tanstack/react-query'
import type { DisciplineResponse } from '@turma/shared'
import { api } from '../lib/api'

/** Fileira rolável de filtros por disciplina ("Todas" + uma por disciplina). */
export function DisciplineChips({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const q = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const list = q.data ?? []
  if (list.length === 0) return null

  const chip = (active: boolean) =>
    `flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap ${
      active ? 'border-brand bg-brand text-surface' : 'border-line bg-surface text-ink hover:border-teal-500'
    }`

  return (
    <div role="group" aria-label="Filtrar por disciplina" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
      <button type="button" aria-pressed={!value} onClick={() => onChange(null)} className={chip(!value)}>
        Todas
      </button>
      {list.map((d) => (
        <button key={d.id} type="button" aria-pressed={value === d.id} onClick={() => onChange(value === d.id ? null : d.id)} className={chip(value === d.id)} title={d.name}>
          <span className="size-2.5 rounded-full" style={{ backgroundColor: d.color }} aria-hidden />
          {d.shortName}
        </button>
      ))}
    </div>
  )
}
