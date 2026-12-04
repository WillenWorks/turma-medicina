import { groupScope } from './agenda-manager'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { UserRow } from '../repositories/types'

/** Turmas que o usuário enxerga (as dele + ancestrais). null = sem filtro (conta sem matrícula, ex. admin). */
export async function userScope(catalogRepo: DefaultCatalogRepository, user: UserRow): Promise<string[] | null> {
  const term = await catalogRepo.currentTerm()
  if (!term || !user.studentId) {
    return null
  }
  const [groups, mine] = await Promise.all([catalogRepo.groups(term.id), catalogRepo.groupIdsOfStudent(user.studentId)])
  return [...groupScope(mine.map((g) => g.id), groups)]
}

/** Quantos alunos cada turma tem (e o total, para itens "de todos"). */
export async function audienceCounts(catalogRepo: DefaultCatalogRepository) {
  const term = await catalogRepo.currentTerm()
  if (!term) {
    return { total: 0, byGroup: new Map<string, number>() }
  }
  const [rows, groups] = await Promise.all([catalogRepo.activeStudentsWithGroups(term.id), catalogRepo.groups(term.id)])
  const total = new Set(rows.map((r) => r.id)).size
  const byGroup = new Map<string, number>()
  for (const r of rows) {
    if (r.groupId) {
      byGroup.set(r.groupId, (byGroup.get(r.groupId) ?? 0) + 1)
    }
  }
  for (const g of groups) {
    if (g.kind === 'periodo') {
      byGroup.set(g.id, total)
    }
  }
  return { total, byGroup }
}
