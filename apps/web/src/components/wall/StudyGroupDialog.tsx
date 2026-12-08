import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import type { DisciplineResponse } from '@turma/shared'
import { api } from '../../lib/api'
import { todayLocal } from '../../lib/dates'
import { WALLS_KEY } from '../../lib/wall'
import { Dialog, FormError } from '../Dialog'
import { MemberPicker } from './MemberPicker'

export interface StudyGroupDraft {
  name?: string
  endsOn?: string | null
  disciplineId?: string | null
  studentIds?: string[]
}

/** Novo grupo de estudo: qualquer aluno cria; todos os membros são iguais. */
export function StudyGroupDialog({ open, onClose, draft, myStudentId }: { open: boolean; onClose: () => void; draft?: StudyGroupDraft; myStudentId: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines'), enabled: open })
  const [name, setName] = useState(draft?.name ?? '')
  const [hasEnd, setHasEnd] = useState(Boolean(draft?.endsOn))
  // Atalho de uma aula que já passou: o fim não pode ficar no passado.
  const [endsOn, setEndsOn] = useState(draft?.endsOn && draft.endsOn >= todayLocal() ? draft.endsOn : todayLocal())
  const [disciplineId, setDisciplineId] = useState(draft?.disciplineId ?? '')
  const [studentIds, setStudentIds] = useState((draft?.studentIds ?? []).filter((s) => s !== myStudentId))

  const create = useMutation({
    mutationFn: () =>
      api.post<{ space: string }>('/study-groups/create', { name: name.trim(), endsOn: hasEnd ? endsOn : null, disciplineId: disciplineId || null, studentIds }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: WALLS_KEY })
      onClose()
      void navigate(`/grupos/mural?space=${r.space}`)
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate()
  }

  return (
    <Dialog open={open} onClose={onClose} title="Novo grupo de estudo">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label">Nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} className="field" placeholder="Ex.: PBL — caso 4" />
        </label>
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
        <fieldset>
          <legend className="label">Até quando?</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" checked={!hasEnd} onChange={() => setHasEnd(false)} className="size-5 accent-emerald-700" /> Sem data (encerra após 60 dias sem postagens)
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" checked={hasEnd} onChange={() => setHasEnd(true)} className="size-5 accent-emerald-700" /> Até o dia
            <input type="date" value={endsOn} min={todayLocal()} onChange={(e) => { setEndsOn(e.target.value); setHasEnd(true) }} className="field w-auto" aria-label="Data de fim" />
          </label>
        </fieldset>
        <div>
          <p className="label">Colegas (você já entra)</p>
          <MemberPicker selected={studentIds} onChange={setStudentIds} exclude={[myStudentId]} />
        </div>
        <FormError error={create.error} />
        <button type="submit" disabled={create.isPending || name.trim().length < 2} className="btn-primary w-full">
          Criar grupo e abrir o mural
        </button>
      </form>
    </Dialog>
  )
}
