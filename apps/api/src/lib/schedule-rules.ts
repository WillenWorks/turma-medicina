import { addDays } from '@turma/shared'

export type SlotChangePlan = { mode: 'in_place' } | { mode: 'split'; closeOn: string }

/** Mudança "desta data em diante": se a linha já valia antes, ela termina na véspera e nasce outra. */
export function planSlotChange(validFrom: string, effectiveFrom: string): SlotChangePlan {
  return effectiveFrom <= validFrom ? { mode: 'in_place' } : { mode: 'split', closeOn: addDays(effectiveFrom, -1) }
}
