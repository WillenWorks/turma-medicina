import { AppError } from '../lib/errors'
import {
  normalizeDiscipline,
  parseRoster,
  validateDiscipline,
  validateRoster,
  type DisciplineInput,
  type DisciplineProblem,
  type RosterRow,
  type RowProblem,
} from '../lib/roster-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultRosterRepository } from '../repositories/roster-repository'

const DISCIPLINE_MESSAGES: Record<DisciplineProblem, string> = {
  codigo: 'Código: letras maiúsculas, números e hífen (até 16), ex.: MED01.',
  nome: 'Informe o nome da disciplina (até 120 caracteres).',
  nome_curto: 'Nome curto com até 24 caracteres.',
  cor: 'Cor no formato #rrggbb.',
}

export const ROW_MESSAGES: Record<RowProblem, string> = {
  sem_codigo: 'sem código',
  codigo_invalido: 'código inválido',
  sem_nome: 'sem nome',
  codigo_repetido: 'código repetido na planilha',
  turma_inexistente: 'turma não existe',
  subturma_inexistente: 'subturma não existe',
}

export interface ImportPreviewRow extends RosterRow {
  action: 'novo' | 'atualizar' | 'erro'
  problems: string[]
}

export interface ImportPreview {
  rows: ImportPreviewRow[]
  summary: { novos: number; atualizar: number; erros: number }
}

/** Montar a turma pelo site (spec 0024): disciplinas e importação de alunos, no período atual da turma. */
export class RosterManager {
  constructor(
    private readonly repo: DefaultRosterRepository,
    private readonly catalog: Pick<DefaultCatalogRepository, 'currentTerm'>,
  ) {}

  private async termId(): Promise<string> {
    const term = await this.catalog.currentTerm()
    if (!term) throw new AppError('CONFLICT', 'A turma ainda não tem período atual.')
    return term.id
  }

  private async checked(termId: string, input: DisciplineInput, exceptId?: string) {
    const d = normalizeDiscipline(input, await this.repo.disciplineColors(termId))
    const problems = validateDiscipline(d)
    if (problems.length) throw new AppError('VALIDATION', problems.map((p) => DISCIPLINE_MESSAGES[p]).join(' '))
    if (await this.repo.disciplineCodeTaken(termId, d.code, exceptId)) {
      throw new AppError('CONFLICT', `Já existe uma disciplina com o código ${d.code}.`, [{ field: 'code', message: 'já existe' }])
    }
    return d
  }

  async createDiscipline(input: DisciplineInput): Promise<{ id: string }> {
    const termId = await this.termId()
    return { id: await this.repo.insertDiscipline(termId, await this.checked(termId, input)) }
  }

  async updateDiscipline(id: string, input: DisciplineInput): Promise<{ id: string }> {
    const termId = await this.termId()
    const color = await this.repo.disciplineInTerm(id, termId)
    if (!color) throw new AppError('NOT_FOUND', 'Disciplina não encontrada.')
    // Sem cor no pedido, mantém a atual.
    await this.repo.updateDiscipline(id, await this.checked(termId, { ...input, color: input.color || color }, id))
    return { id }
  }

  async deleteDiscipline(id: string): Promise<{ id: string }> {
    const termId = await this.termId()
    if (!(await this.repo.disciplineInTerm(id, termId))) throw new AppError('NOT_FOUND', 'Disciplina não encontrada.')
    await this.repo.deleteDiscipline(id)
    return { id }
  }

  private async analyze(text: string): Promise<{ preview: ImportPreview; rows: RosterRow[]; groups: Map<string, string> }> {
    const parsed = parseRoster(text)
    if (!parsed.ok) throw new AppError('VALIDATION', parsed.error)
    const termId = await this.termId()
    const groupRows = await this.repo.importableGroups(termId)
    const groups = new Map(groupRows.map((g) => [g.code, g.id]))
    const sets = {
      turmas: new Set(groupRows.filter((g) => g.kind === 'turma').map((g) => g.code)),
      subturmas: new Set(groupRows.filter((g) => g.kind === 'subturma').map((g) => g.code)),
    }
    const problems = validateRoster(parsed.rows, sets)
    const existing = await this.repo.existingCodes(parsed.rows.map((r) => r.codigo).filter(Boolean))
    const rows: ImportPreviewRow[] = parsed.rows.map((r, i) => {
      const p = problems[i] ?? []
      return { ...r, action: p.length ? 'erro' : existing.has(r.codigo) ? 'atualizar' : 'novo', problems: p.map((x) => ROW_MESSAGES[x]) }
    })
    const summary = {
      novos: rows.filter((r) => r.action === 'novo').length,
      atualizar: rows.filter((r) => r.action === 'atualizar').length,
      erros: rows.filter((r) => r.action === 'erro').length,
    }
    return { preview: { rows, summary }, rows: parsed.rows, groups }
  }

  async previewImport(text: string): Promise<ImportPreview> {
    return (await this.analyze(text)).preview
  }

  async applyImport(text: string): Promise<{ created: number; updated: number }> {
    const { preview, rows, groups } = await this.analyze(text)
    if (preview.summary.erros > 0) {
      throw new AppError('VALIDATION', `A planilha tem ${preview.summary.erros} linha(s) com erro. Corrija e confira a prévia de novo.`)
    }
    return this.repo.applyImport(rows, groups)
  }
}
