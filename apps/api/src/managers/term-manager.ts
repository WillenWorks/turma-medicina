import { AppError } from '../lib/errors'
import { dayBefore, nextTermDefaults, rootCode, validateAdvance, type AdvanceProblem } from '../lib/term-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { AdvanceSummary, DefaultTermRepository } from '../repositories/term-repository'

const MESSAGES: Record<AdvanceProblem, string> = {
  rotulo: 'Nome do período com 2 a 60 caracteres.',
  data: 'Data de início inválida.',
  data_anterior: 'O novo período precisa começar depois do início do período atual.',
  ultimo: 'A turma já está no último período.',
}

/** Passagem de período (spec 0028): só o admin da turma. */
export class TermManager {
  constructor(
    private readonly catalog: Pick<DefaultCatalogRepository, 'currentTerm'>,
    private readonly repo: DefaultTermRepository,
  ) {}

  private async current() {
    const term = await this.catalog.currentTerm()
    if (!term) throw new AppError('NOT_FOUND', 'A turma ainda não tem período.')
    return term
  }

  async overview() {
    const term = await this.current()
    const counts = await this.repo.counts(term.id)
    return {
      current: { id: term.id, label: term.label, periodNumber: term.periodNumber, startsOn: term.startsOn },
      next: nextTermDefaults(term),
      counts,
    }
  }

  async advance(input: { label: string; startsOn: string; copyDisciplines: boolean; currentTermId: string }): Promise<AdvanceSummary> {
    const term = await this.current()
    // Evita passar duas vezes (dois cliques, duas abas): a tela manda o período que estava vendo.
    if (term.id !== input.currentTermId) throw new AppError('CONFLICT', 'O período já foi trocado. Recarregue a página.')
    const problems = validateAdvance(term, input)
    if (problems.length) throw new AppError('VALIDATION', problems.map((p) => MESSAGES[p]).join(' '))
    const { periodNumber } = nextTermDefaults(term)
    return this.repo.advance({
      fromTermId: term.id,
      label: input.label.trim(),
      periodNumber,
      startsOn: input.startsOn,
      previousEndsOn: dayBefore(input.startsOn),
      rootCode: rootCode(periodNumber),
      copyDisciplines: input.copyDisciplines,
    })
  }
}
