import type { DisciplineResponse, GroupKind, GroupResponse, Role } from '@turma/shared'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'

export class CatalogManager {
  constructor(private readonly repo: DefaultCatalogRepository) {}

  async groups(): Promise<GroupResponse[]> {
    const term = await this.repo.currentTerm()
    if (!term) {
      return []
    }
    const groups = await this.repo.groups(term.id)
    const members = await this.repo.groupMembers(groups.map((g) => g.id))
    return groups.map((g) => ({
      ...g,
      kind: g.kind as GroupKind,
      members: members
        .filter((m) => m.groupId === g.id)
        .map((m) => ({ nome: m.nome, role: (m.userRole ?? m.grantedRole ?? 'aluno') as Role })),
    }))
  }

  async disciplines(): Promise<DisciplineResponse[]> {
    const term = await this.repo.currentTerm()
    if (!term) {
      return []
    }
    const list = await this.repo.disciplines(term.id)
    const profs = await this.repo.disciplineProfessors(list.map((d) => d.id))
    return list.map((d) => ({
      ...d,
      professors: profs.filter((p) => p.disciplineId === d.id).map((p) => ({ id: p.professorId, name: p.name, groupCode: p.groupCode })),
    }))
  }

  async studentGroups(studentId: string) {
    const term = await this.repo.currentTerm()
    if (!term) {
      return []
    }
    const [all, mine] = await Promise.all([this.repo.groups(term.id), this.repo.groupIdsOfStudent(studentId)])
    const ids = new Set(mine.map((m) => m.id))
    return all.filter((g) => ids.has(g.id)).map((g) => ({ id: g.id, code: g.code, kind: g.kind as GroupKind }))
  }
}
