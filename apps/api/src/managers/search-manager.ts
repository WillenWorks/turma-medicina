import type { EventType, MaterialCategory, MaterialKind, SearchResponse } from '@turma/shared'
import { likePattern, normalizeSearchTerm, SEARCH_LIMIT_PER_TYPE, SEARCH_MIN_CHARS, searchWords } from '../lib/search-rules'
import { AppError } from '../lib/errors'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultSearchRepository } from '../repositories/search-repository'
import type { UserRow } from '../repositories/types'
import { userScope } from './scope'

/** Busca em provas/eventos, tarefas, materiais, disciplinas e professores, com o mesmo escopo de turma da agenda (spec 0010). */
export class SearchManager {
  constructor(
    private readonly searchRepo: DefaultSearchRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
  ) {}

  async search(user: UserRow, raw: string): Promise<SearchResponse> {
    const term = normalizeSearchTerm(raw)
    if (!term) {
      throw new AppError('VALIDATION', `Digite pelo menos ${SEARCH_MIN_CHARS} letras.`, [{ field: 'q', message: 'curto demais' }])
    }
    const patterns = searchWords(term).map(likePattern)
    const [scope, termRow] = await Promise.all([userScope(this.catalogRepo, user), this.catalogRepo.currentTerm()])
    const [events, tasks, materials, disciplines, professors] = await Promise.all([
      this.searchRepo.events(patterns, scope, user.id, SEARCH_LIMIT_PER_TYPE),
      this.searchRepo.tasks(patterns, scope, SEARCH_LIMIT_PER_TYPE),
      this.searchRepo.materials(patterns, SEARCH_LIMIT_PER_TYPE),
      termRow ? this.searchRepo.disciplines(patterns, termRow.id, SEARCH_LIMIT_PER_TYPE) : Promise.resolve([]),
      this.searchRepo.professors(patterns, SEARCH_LIMIT_PER_TYPE),
    ])
    return {
      query: term,
      events: events.map((e) => ({ ...e, type: e.type as EventType, startsAt: e.startsAt.toISOString() })),
      tasks: tasks.map((t) => ({ ...t, dueAt: t.dueAt?.toISOString() ?? null })),
      materials: materials.map((m) => ({ ...m, kind: m.kind as MaterialKind, category: m.category as MaterialCategory, createdAt: m.createdAt.toISOString() })),
      disciplines,
      professors,
    }
  }
}
