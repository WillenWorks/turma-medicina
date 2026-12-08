import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { titleCase } from '../../lib/format'
import { fold } from '../../help/search'
import { useClassmates } from '../../lib/wall'

/** Escolher colegas (busca sem acento). `exclude`: quem já está e não aparece na lista. */
export function MemberPicker({ selected, onChange, exclude = [] }: { selected: string[]; onChange: (ids: string[]) => void; exclude?: string[] }) {
  const q = useClassmates()
  const [filter, setFilter] = useState('')
  const hidden = useMemo(() => new Set(exclude), [exclude])
  const list = (q.data ?? []).filter((s) => !hidden.has(s.studentId) && fold(s.name).includes(fold(filter.trim())))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Buscar colega</span>
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar colega…" className="field pl-9" />
      </label>
      <p className="mt-1 text-xs text-ink-muted">{selected.length} escolhido(s)</p>
      <ul className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-line">
        {q.isLoading && <li className="p-3 text-sm text-ink-muted">Carregando…</li>}
        {list.map((s) => (
          <li key={s.studentId}>
            <label className="flex min-h-11 items-center gap-3 px-3 hover:bg-parchment/60">
              <input type="checkbox" checked={selected.includes(s.studentId)} onChange={() => toggle(s.studentId)} className="size-5 accent-emerald-700" />
              {titleCase(s.name)}
            </label>
          </li>
        ))}
        {q.data && list.length === 0 && <li className="p-3 text-sm text-ink-muted">Ninguém encontrado.</li>}
      </ul>
    </div>
  )
}
