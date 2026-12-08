import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { canPublish, type DisciplineResponse, type DivisionItem } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { Dialog, FormError } from '../components/Dialog'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { MemberPicker } from '../components/wall/MemberPicker'
import { api } from '../lib/api'
import { titleCase } from '../lib/format'

const KEY = ['divisions']

/** Liderança: divisões da turma (ex.: inglês por nível). Cada divisão vira turma com mural e pode ser público de aulas e avisos. */
export function DivisionsPage() {
  const { data: me } = useMe()
  const allowed = me ? canPublish(me.user.role) : false
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<DivisionItem[]>('/divisions'), enabled: allowed })
  const [editing, setEditing] = useState<DivisionItem | 'new' | null>(null)
  if (!allowed) return <p className="card p-4">Só a liderança da turma organiza as divisões.</p>

  return (
    <div className="max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">Divisões</h1>
        <button type="button" onClick={() => setEditing('new')} className="btn-primary">
          <Plus size={18} aria-hidden /> Nova divisão
        </button>
      </div>
      <p className="mt-1 mb-6 text-ink-muted">
        Para quando a turma se divide de outro jeito que A/B (ex.: inglês por nível). Cada divisão tem mural próprio e pode ser escolhida como
        público de aulas na grade e de avisos. Reimportar a lista de alunos não mexe nas divisões.
      </p>
      {q.isLoading && <Skeleton lines={3} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title="Nenhuma divisão criada." />}
      <ul className="space-y-3">
        {q.data?.map((d) => (
          <li key={d.id} className="card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-brand-strong">
                  {d.name} <span className="ml-1 rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-brand">{d.code}</span>
                </p>
                <p className="text-sm text-ink-muted">{d.students.length} alunos</p>
              </div>
              <button type="button" onClick={() => setEditing(d)} className="btn-ghost border border-line text-sm">
                <Pencil size={16} aria-hidden /> Editar
              </button>
            </div>
            <p className="mt-2 text-sm">{d.students.map((s) => titleCase(s.name)).join(', ') || '—'}</p>
          </li>
        ))}
      </ul>
      {editing && <DivisionDialog division={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function DivisionDialog({ division, onClose }: { division: DivisionItem | null; onClose: () => void }) {
  const qc = useQueryClient()
  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const [code, setCode] = useState(division?.code ?? '')
  const [name, setName] = useState(division?.name ?? '')
  const [disciplineId, setDisciplineId] = useState(division?.disciplineId ?? '')
  const [studentIds, setStudentIds] = useState(division?.students.map((s) => s.studentId) ?? [])
  const done = () => {
    void qc.invalidateQueries({ queryKey: KEY })
    void qc.invalidateQueries({ queryKey: ['groups'] })
    onClose()
  }
  const save = useMutation({
    mutationFn: () => api.post('/divisions/save', { code: code.trim(), name: name.trim(), disciplineId: disciplineId || null, studentIds }, { id: division?.id }),
    onSuccess: done,
  })
  const remove = useMutation({ mutationFn: () => api.post('/divisions/delete', undefined, { id: division?.id }), onSuccess: done })

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }

  return (
    <Dialog open onClose={onClose} title={division ? 'Editar divisão' : 'Nova divisão'}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <label className="block">
            <span className="label">Código</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} required maxLength={14} className="field" placeholder="ING-AV" />
          </label>
          <label className="block">
            <span className="label">Nome</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} className="field" placeholder="Inglês — Avançado" />
          </label>
        </div>
        <label className="block">
          <span className="label">Disciplina (opcional)</span>
          <select value={disciplineId} onChange={(e) => setDisciplineId(e.target.value)} className="field">
            <option value="">Nenhuma</option>
            {disciplines.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <p className="label">Alunos</p>
          <MemberPicker selected={studentIds} onChange={setStudentIds} />
        </div>
        <FormError error={save.error ?? remove.error} />
        <button type="submit" disabled={save.isPending} className="btn-primary w-full">
          Salvar
        </button>
        {division && (
          <button
            type="button"
            onClick={() => window.confirm(`Apagar a divisão "${division.name}"? O mural dela é excluído junto.`) && remove.mutate()}
            className="btn-ghost w-full border border-line text-danger"
          >
            <Trash2 size={16} aria-hidden /> Apagar divisão
          </button>
        )}
      </form>
    </Dialog>
  )
}
