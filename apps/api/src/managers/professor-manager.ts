import type { ProfessorResponse, ProfessorTitle } from '@turma/shared'
import type { SaveProfessorRequest, SetProfessorDisciplinesRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { diffLinks } from '../lib/professor-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultProfessorRepository } from '../repositories/professor-repository'
import type { UserRow } from '../repositories/types'

/**
 * Professores e seus contatos (spec 0021). Quem entrou no site lê; liderança e admin editam (a rota exige canPublish).
 */
export class ProfessorManager {
  constructor(
    private readonly repo: DefaultProfessorRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
  ) {}

  async list(): Promise<ProfessorResponse[]> {
    const [profs, term] = await Promise.all([this.repo.list(), this.catalogRepo.currentTerm()])
    const links = term ? await this.repo.linksOf(profs.map((p) => p.id), term.id) : []
    return profs.map((p) => ({
      id: p.id,
      name: p.name,
      title: p.title as ProfessorTitle,
      emails: p.emails,
      whatsapp: p.whatsapp,
      disciplines: links
        .filter((l) => l.professorId === p.id)
        .map((l) => ({ disciplineId: l.disciplineId, disciplineName: l.disciplineName, shortName: l.shortName, color: l.color, groupId: l.groupId, groupCode: l.groupCode })),
    }))
  }

  async create(user: UserRow, input: SaveProfessorRequest): Promise<{ id: string }> {
    if (await this.repo.nameTaken(input.name)) {
      throw new AppError('CONFLICT', 'Já existe um professor com esse nome.', [{ field: 'name', message: 'já existe' }])
    }
    return { id: await this.repo.insert(input, user.id) }
  }

  async update(user: UserRow, id: string, input: SaveProfessorRequest): Promise<{ id: string }> {
    await this.mustExist(id)
    if (await this.repo.nameTaken(input.name, id)) {
      throw new AppError('CONFLICT', 'Já existe um professor com esse nome.', [{ field: 'name', message: 'já existe' }])
    }
    await this.repo.update(id, input, user.id)
    return { id }
  }

  /** Recebe a lista completa de vínculos desejada (disciplina + turma opcional) e acerta o banco. */
  async setDisciplines(user: UserRow, id: string, input: SetProfessorDisciplinesRequest): Promise<{ id: string }> {
    await this.mustExist(id)
    const term = await this.catalogRepo.currentTerm()
    if (!term) {
      throw new AppError('CONFLICT', 'Não há período letivo ativo.')
    }
    const wanted = input.links.map((l) => ({ disciplineId: l.disciplineId, groupId: l.groupId ?? null }))
    const found = await this.repo.existing(
      term.id,
      [...new Set(wanted.map((l) => l.disciplineId))],
      [...new Set(wanted.flatMap((l) => (l.groupId ? [l.groupId] : [])))],
    )
    if (wanted.some((l) => !found.disciplineIds.has(l.disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'links.discipline_id', message: 'não existe' }])
    }
    if (wanted.some((l) => l.groupId && !found.groupIds.has(l.groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'links.group_id', message: 'não existe' }])
    }
    // Só mexe nos vínculos do período atual; os de períodos antigos ficam como estão.
    const current = await this.repo.linksOf([id], term.id)
    const { add, removeIds } = diffLinks(current, wanted)
    await this.repo.applyLinks(id, add, removeIds, user.id)
    return { id }
  }

  async delete(user: UserRow, id: string): Promise<{ id: string }> {
    await this.mustExist(id)
    await this.repo.softDelete(id, user.id)
    return { id }
  }

  private async mustExist(id: string) {
    if (!(await this.repo.byId(id))) {
      throw new AppError('NOT_FOUND', 'Professor não encontrado.')
    }
  }
}
