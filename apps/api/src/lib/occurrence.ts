import type { SessionStatus, WearItem } from '@turma/shared'

/** Exceção registrada para uma ocorrência (aula X na data D). Campos null = vale a grade. */
export interface SlotOverride {
  status: SessionStatus
  startTime: string | null
  endTime: string | null
  audienceGroupId: string | null
  audienceGroupCode: string | null
  roomName: string | null
  notes: string | null
  wearItems: WearItem[] | null
}

export const occurrenceKey = (slotId: string, date: string) => `${slotId}:${date}`
