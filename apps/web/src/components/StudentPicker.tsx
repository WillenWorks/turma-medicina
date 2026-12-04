import { Check, Lock, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { StudentOption, WorkGroupResponse } from '@turma/shared'
import { titleCase } from '../lib/format'

interface Props {
  students: StudentOption[]
  groups: WorkGroupResponse[]
  /** Grupo sendo editado (null = novo grupo). */
  targetGroupId: string | null
  /** Alunos que não podem ser desmarcados (ex.: o próprio criador). */
  locked: string[]
  selected: string[]
  onChange: (ids: string[]) => void
  capacity: number
}

export function StudentPicker({ students, groups, targetGroupId, locked, selected, onChange, capacity }: Props) {
  const [query, setQuery] = useState('')
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])
  const q = query.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const visible = students.filter((s) => s.workGroupId !== targetGroupId || targetGroupId === null)
  const filtered = visible.filter((s) => !q || s.nome.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(q))
  const free = filtered.filter((s) => !s.workGroupId)
  const taken = filtered.filter((s) => s.workGroupId)
  const full = selected.length >= capacity

  function toggle(id: string) {
    if (locked.includes(id)) return
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  }

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Buscar aluno</span>
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar pelo nome" className="field pl-10" />
      </label>
      <p className="mt-2 text-sm text-ink-muted" aria-live="polite">
        {selected.length} de {capacity} vagas · {free.length} livre{free.length === 1 ? '' : 's'}
      </p>
      <ul className="mt-2 max-h-[45dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {free.map((s) => {
          const checked = selected.includes(s.id)
          const isLocked = locked.includes(s.id)
          const disabled = isLocked || (!checked && full)
          return (
            <li key={s.id}>
              <label className={`flex min-h-12 items-center gap-3 px-3 ${disabled && !checked ? 'opacity-50' : 'cursor-pointer hover:bg-parchment'}`}>
                <input type="checkbox" className="size-5 accent-emerald-700" checked={checked} disabled={disabled} onChange={() => toggle(s.id)} />
                <span className="flex-1">{titleCase(s.nome)}</span>
                {s.subgroupCode && <span className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-emerald-800">{s.subgroupCode}</span>}
                {isLocked && <Lock size={14} className="text-ink-muted" aria-label="você" />}
              </label>
            </li>
          )
        })}
        {taken.map((s) => (
          <li key={s.id} className="flex min-h-12 items-center gap-3 bg-parchment/60 px-3 text-ink-muted">
            <Check size={18} aria-hidden />
            <span className="flex-1 line-through decoration-ink-muted/40">{titleCase(s.nome)}</span>
            <span className="text-xs font-semibold">{groupName.get(s.workGroupId ?? '') ?? 'em grupo'}</span>
          </li>
        ))}
        {filtered.length === 0 && <li className="px-3 py-4 text-sm text-ink-muted">Ninguém com esse nome nesta aula.</li>}
      </ul>
    </div>
  )
}
