// Revisão espaçada (spec 0016): regras puras — quais aulas revisar hoje.
import { addDays, REVIEW_STEP_DAYS, REVIEW_STEPS, type ReviewStep } from '@turma/shared'

/** Atrasadas continuam aparecendo por esses dias depois do vencimento. */
export const REVIEW_GRACE_DAYS = 2
export const REVIEW_LIST_LIMIT = 8

/** Uma aula da agenda do aluno (só o que importa para a revisão). */
export interface ClassOccurrence {
  disciplineId: string | null
  disciplineShortName: string | null
  color: string | null
  sessionDate: string | null
  slotId: string | null
  startsAt: string
  status: string
}

/** Disciplina + data da aula: várias aulas da mesma matéria no mesmo dia viram uma revisão só. */
export interface ReviewUnit {
  disciplineId: string
  disciplineShortName: string
  color: string | null
  classDate: string
  slotId: string
}

export interface DueReview extends ReviewUnit {
  step: ReviewStep
  dueDate: string
  overdue: boolean
}

export const reviewKey = (disciplineId: string, classDate: string, step: ReviewStep) => `${disciplineId}|${classDate}|${step}`

export function reviewUnits(occurrences: ClassOccurrence[], today: string): ReviewUnit[] {
  const units = new Map<string, ReviewUnit & { startsAt: string }>()
  for (const o of occurrences) {
    if (o.status === 'cancelada' || !o.disciplineId || !o.sessionDate || !o.slotId || o.sessionDate >= today) continue
    const key = `${o.disciplineId}|${o.sessionDate}`
    const current = units.get(key)
    if (!current || o.startsAt < current.startsAt) {
      units.set(key, {
        disciplineId: o.disciplineId,
        disciplineShortName: o.disciplineShortName ?? 'Aula',
        color: o.color,
        classDate: o.sessionDate,
        slotId: o.slotId,
        startsAt: o.startsAt,
      })
    }
  }
  return [...units.values()].map(({ startsAt: _startsAt, ...u }) => u)
}

/** Datas de aula (inclusive) que podem ter revisão vencendo hoje, ou null se nenhuma etapa foi escolhida. */
export function reviewRange(today: string, steps: readonly ReviewStep[]): { from: string; to: string } | null {
  if (steps.length === 0) return null
  const days = steps.map((s) => REVIEW_STEP_DAYS[s])
  return { from: addDays(today, -(Math.max(...days) + REVIEW_GRACE_DAYS)), to: addDays(today, -Math.min(...days)) }
}

export function dueReviews(units: ReviewUnit[], today: string, steps: readonly ReviewStep[], done: ReadonlySet<string>): { items: DueReview[]; more: number } {
  const oldest = addDays(today, -REVIEW_GRACE_DAYS)
  const due: DueReview[] = []
  for (const u of units) {
    for (const step of REVIEW_STEPS) {
      if (!steps.includes(step)) continue
      const dueDate = addDays(u.classDate, REVIEW_STEP_DAYS[step])
      if (dueDate > today || dueDate < oldest || done.has(reviewKey(u.disciplineId, u.classDate, step))) continue
      due.push({ ...u, step, dueDate, overdue: dueDate < today })
    }
  }
  // As de hoje primeiro (1 dia → 1 semana → 1 mês); depois as atrasadas, das mais recentes para as mais antigas.
  // Assim quem passou dias sem abrir o site não fica preso às mais antigas.
  due.sort(
    (a, b) =>
      Number(a.overdue) - Number(b.overdue) ||
      b.dueDate.localeCompare(a.dueDate) ||
      REVIEW_STEPS.indexOf(a.step) - REVIEW_STEPS.indexOf(b.step) ||
      a.disciplineShortName.localeCompare(b.disciplineShortName, 'pt-BR'),
  )
  return { items: due.slice(0, REVIEW_LIST_LIMIT), more: Math.max(0, due.length - REVIEW_LIST_LIMIT) }
}

export function isReviewable(units: ReviewUnit[], disciplineId: string, classDate: string, step: ReviewStep, today: string): boolean {
  return units.some((u) => u.disciplineId === disciplineId && u.classDate === classDate) && addDays(classDate, REVIEW_STEP_DAYS[step]) <= today
}
