import { sameWearItems, type WearItem } from '@turma/shared'

/** O que interessa comparar numa edição de evento ou tarefa (tarefa não tem tipo nem "dia todo"). */
export interface ChangeSnapshot {
  type?: string
  title: string
  description: string | null
  /** Início do evento ou prazo da tarefa (nulo = tarefa sem prazo). */
  at: Date | null
  /** Fim do evento (tarefa não tem). */
  endAt?: Date | null
  allDay?: boolean
  disciplineId: string | null
  groupId: string | null
  /** Só eventos (spec 0033). */
  wearItems?: WearItem[] | null
}

export type ChangeField = 'data' | 'fim' | 'titulo' | 'tipo' | 'detalhes' | 'disciplina' | 'turma' | 'roupa'

const FIELD_LABELS: Record<Exclude<ChangeField, 'data'>, string> = {
  fim: 'horário de término',
  titulo: 'título',
  tipo: 'tipo',
  detalhes: 'detalhes',
  disciplina: 'disciplina',
  turma: 'turma',
  roupa: 'roupa e itens para levar',
}

export function changedFields(before: ChangeSnapshot, after: ChangeSnapshot): ChangeField[] {
  const out: ChangeField[] = []
  if ((before.at?.getTime() ?? null) !== (after.at?.getTime() ?? null) || Boolean(before.allDay) !== Boolean(after.allDay)) out.push('data')
  if ((before.endAt?.getTime() ?? null) !== (after.endAt?.getTime() ?? null)) out.push('fim')
  if (before.title !== after.title) out.push('titulo')
  if ((before.type ?? null) !== (after.type ?? null)) out.push('tipo')
  if ((before.description || null) !== (after.description || null)) out.push('detalhes')
  if (before.disciplineId !== after.disciplineId) out.push('disciplina')
  if (before.groupId !== after.groupId) out.push('turma')
  if (!sameWearItems(before.wearItems ?? null, after.wearItems ?? null)) out.push('roupa')
  return out
}

/** Corpo do aviso de edição. `before`/`after` são as datas já formatadas (nulo = sem prazo). */
export function changeSummary(
  fields: ChangeField[],
  when: { dateLabel: 'data' | 'prazo'; before: string | null; after: string | null },
): string {
  const others = fields.filter((f): f is Exclude<ChangeField, 'data'> => f !== 'data').map((f) => FIELD_LABELS[f])
  const othersText = others.join(', ')
  if (fields.includes('data')) {
    const prefix = when.dateLabel === 'prazo' ? 'Novo prazo' : 'Nova data'
    const line = `${prefix}: ${when.after ?? 'sem prazo'} (antes: ${when.before ?? 'sem prazo'})`
    return others.length ? `${line}\nTambém mudou: ${othersText}.` : line
  }
  const label = when.dateLabel === 'prazo' ? 'Prazo' : 'Data'
  return when.after ? `${label}: ${when.after} · Mudou: ${othersText}.` : `Mudou: ${othersText}.`
}

/** Sufixo que "aposenta" uma chave de lembrete já usada, liberando-a para a nova data. */
export const retiredReminderSuffix = (now: Date) => `:substituido:${now.getTime()}`

export const retiredReminderKey = (key: string, now: Date) => `${key}${retiredReminderSuffix(now)}`
