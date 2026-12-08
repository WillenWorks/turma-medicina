import { addDays, APP_TIMEZONE, localDateInZone, localToUtc, resolvePreferences, type ReviewsTodayResponse, type ReviewStep } from '@turma/shared'
import type { MarkReviewRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { dueReviews, isReviewable, reviewKey, reviewRange, reviewUnits, type ReviewUnit } from '../lib/review-rules'
import type { DefaultReviewRepository } from '../repositories/review-repository'
import type { UserRow } from '../repositories/types'
import type { AgendaManager } from './agenda-manager'

const SUMMARY_MAX_CHARS = 240

/** Revisão espaçada (spec 0016): o que revisar hoje, a partir das aulas que a pessoa teve. */
export class ReviewManager {
  constructor(
    private readonly repo: DefaultReviewRepository,
    private readonly agenda: AgendaManager,
  ) {}

  async today(user: UserRow, now = new Date()): Promise<ReviewsTodayResponse> {
    const study = resolvePreferences(user.preferences).study
    const today = localDateInZone(now, APP_TIMEZONE)
    const range = study.reviews ? reviewRange(today, study.steps) : null
    if (!range || !user.studentId) return { items: [], more: 0 }

    const units = await this.units(user, range.from, range.to, today)
    const marks = await this.repo.marks(user.id, range.from, range.to)
    const done = new Set(marks.map((m) => reviewKey(m.disciplineId, m.classDate, m.step as ReviewStep)))
    const { items, more } = dueReviews(units, today, study.steps, done)
    const summaries = await this.repo.summaries([...new Set(items.map((i) => i.disciplineId))], range.from, range.to)
    return {
      items: items.map((i) => {
        const summary = summaries.get(`${i.disciplineId}|${i.classDate}`) ?? null
        return { ...i, summary: summary && summary.length > SUMMARY_MAX_CHARS ? `${summary.slice(0, SUMMARY_MAX_CHARS - 1).trimEnd()}…` : summary }
      }),
      more,
    }
  }

  async mark(user: UserRow, input: MarkReviewRequest, now = new Date()): Promise<{ done: boolean }> {
    const key = { userId: user.id, disciplineId: input.disciplineId, classDate: input.classDate, step: input.step }
    if (!input.done) {
      await this.repo.unmark(key)
      return { done: false }
    }
    const today = localDateInZone(now, APP_TIMEZONE)
    const units = user.studentId ? await this.units(user, input.classDate, input.classDate, today) : []
    if (!isReviewable(units, input.disciplineId, input.classDate, input.step, today)) {
      throw new AppError('VALIDATION', 'Esta revisão não existe para você (aula de outra turma ou ainda não chegou o dia).')
    }
    await this.repo.mark(key)
    return { done: true }
  }

  /** Aulas da própria grade (mesma visão "minhas turmas" da agenda) entre as datas, inclusive. */
  private async units(user: UserRow, from: string, to: string, today: string): Promise<ReviewUnit[]> {
    const items = await this.agenda.agenda(user, localToUtc(from, '00:00', APP_TIMEZONE), localToUtc(addDays(to, 1), '00:00', APP_TIMEZONE), undefined, 'mine')
    return reviewUnits(items.filter((i) => i.source === 'slot'), today)
  }
}
