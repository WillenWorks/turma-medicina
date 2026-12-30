import type { CreateSlotRequest, UpdateSlotRequest } from '@turma/shared/schemas'
import type { ScheduleSlotResponse, SlotKind, WearItem } from '@turma/shared'
import { todayLocal } from '../lib/today'
import { AppError } from '../lib/errors'
import { planSlotChange } from '../lib/schedule-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultRoomRepository } from '../repositories/room-repository'
import type { DefaultScheduleRepository } from '../repositories/schedule-repository'

const MANUAL_SOURCE = 'manual'

export class ScheduleManager {
  constructor(
    private readonly scheduleRepo: DefaultScheduleRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly roomRepo: DefaultRoomRepository,
  ) {}

  async listSlots(): Promise<ScheduleSlotResponse[]> {
    const term = await this.requireTerm()
    const rows = await this.scheduleRepo.listCurrent(term.id, todayLocal())
    return rows.map(({ disciplineShortName: _s, ...r }) => ({
      ...r,
      kind: r.kind as SlotKind,
      startTime: r.startTime.slice(0, 5),
      endTime: r.endTime.slice(0, 5),
    }))
  }

  async createSlot(input: CreateSlotRequest) {
    const term = await this.requireTerm()
    const values = await this.slotValues(input)
    const id = await this.scheduleRepo.insert({ ...values, wearItems: input.wearItems ?? null, termId: term.id, validFrom: input.validFrom, source: MANUAL_SOURCE })
    return { id }
  }

  /** Alteração "desta data em diante": aulas anteriores continuam como eram. */
  async updateSlot(id: string, input: UpdateSlotRequest) {
    const slot = await this.requireSlot(id, input.effectiveFrom)
    const values = await this.slotValues(input)
    const plan = planSlotChange(slot.validFrom, input.effectiveFrom)
    if (plan.mode === 'in_place') {
      await this.scheduleRepo.updateInPlace(id, values)
      return { id }
    }
    const newId = await this.scheduleRepo.split(id, plan.closeOn, {
      ...values,
      termId: slot.termId,
      validFrom: input.effectiveFrom,
      validUntil: slot.validUntil,
      wearItems: slot.wearItems,
      source: MANUAL_SOURCE,
    })
    return { id: newId }
  }

  /** Roupa branca, touca e máscara (spec 0033): não divide a linha e aceita linha já encerrada. Sem aviso à turma. */
  async setWearItems(id: string, wearItems: WearItem[]) {
    if (!(await this.scheduleRepo.raw(id))) {
      throw new AppError('NOT_FOUND', 'Aula da grade não encontrada.')
    }
    await this.scheduleRepo.setSlotWearItems(id, wearItems)
    return { id }
  }

  async removeSlot(id: string, effectiveFrom: string) {
    const slot = await this.requireSlot(id, effectiveFrom)
    const plan = planSlotChange(slot.validFrom, effectiveFrom)
    if (plan.mode === 'in_place') {
      await this.scheduleRepo.softDelete(id)
    } else {
      await this.scheduleRepo.close(id, plan.closeOn)
    }
    return { removed: true }
  }

  private async requireTerm() {
    const term = await this.catalogRepo.currentTerm()
    if (!term) {
      throw new AppError('NOT_FOUND', 'Nenhum período letivo ativo.')
    }
    return term
  }

  private async requireSlot(id: string, effectiveFrom: string) {
    const slot = await this.scheduleRepo.raw(id)
    if (!slot) {
      throw new AppError('NOT_FOUND', 'Aula da grade não encontrada.')
    }
    if (slot.validUntil && effectiveFrom > slot.validUntil) {
      throw new AppError('VALIDATION', 'Essa linha da grade já terminou antes dessa data.', [{ field: 'effective_from', message: 'depois do fim da validade' }])
    }
    return slot
  }

  private async slotValues(input: CreateSlotRequest | UpdateSlotRequest) {
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    if (input.groupId && !(await this.catalogRepo.groupExists(input.groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'group_id', message: 'não existe' }])
    }
    if (input.professorId && !(await this.catalogRepo.professorExists(input.professorId))) {
      throw new AppError('VALIDATION', 'Professor não encontrado.', [{ field: 'professor_id', message: 'não existe' }])
    }
    if (input.kind !== 'area_verde' && !input.disciplineId) {
      throw new AppError('VALIDATION', 'Escolha a disciplina (só Área Verde fica sem disciplina).', [{ field: 'discipline_id', message: 'obrigatória' }])
    }
    return {
      disciplineId: input.disciplineId ?? null,
      groupId: input.groupId ?? null,
      professorId: input.professorId ?? null,
      roomId: input.roomName ? await this.roomRepo.findOrCreate(input.roomName) : null,
      kind: input.kind,
      weekday: input.weekday,
      startTime: input.startTime,
      endTime: input.endTime,
      notes: input.notes ?? null,
    }
  }
}
