/** `divisao` (spec 0018): divisão montada pela liderança, ex.: inglês por nível. */
export const GROUP_KINDS = ['periodo', 'turma', 'subturma', 'divisao'] as const
export type GroupKind = (typeof GROUP_KINDS)[number]

export const EVENT_TYPES = [
  'aula_extra',
  'prova',
  'trabalho',
  'evento',
  'revisao',
  'estudo',
  'lembrete',
  'feriado',
] as const
export type EventType = (typeof EVENT_TYPES)[number]

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  aula_extra: 'Aula extra',
  prova: 'Prova',
  trabalho: 'Trabalho / entrega',
  evento: 'Evento',
  revisao: 'Revisão',
  estudo: 'Estudo',
  lembrete: 'Lembrete',
  feriado: 'Feriado / sem aula',
}

/** Tipos que um aluno comum pode criar na própria agenda pessoal. */
export const PERSONAL_EVENT_TYPES: readonly EventType[] = ['estudo', 'revisao', 'lembrete']

/** Avisos destes tipos saem por e-mail por padrão (quem publica pode desmarcar). */
export const EMAIL_BY_DEFAULT_TYPES: readonly EventType[] = ['prova', 'trabalho']

export const emailByDefault = (type: EventType) => EMAIL_BY_DEFAULT_TYPES.includes(type)

export const VISIBILITIES = ['turma', 'pessoal'] as const
export type Visibility = (typeof VISIBILITIES)[number]

export const SLOT_KINDS = ['teorica', 'pratica', 'tutoria', 'area_verde', 'outro'] as const
export type SlotKind = (typeof SLOT_KINDS)[number]

export const SLOT_KIND_LABELS: Record<SlotKind, string> = {
  teorica: 'Teórica',
  pratica: 'Prática',
  tutoria: 'Tutoria',
  area_verde: 'Área Verde',
  outro: 'Outro',
}

export const STUDENT_STATUS_ACTIVE = 'CURSANDO'

export const APP_TIMEZONE = 'America/Sao_Paulo'

export const SESSION_STATUSES = ['normal', 'cancelada'] as const
export type SessionStatus = (typeof SESSION_STATUSES)[number]

/** Tamanho máximo padrão de um grupo de trabalho (líder/vice/admin ajustam por aula). */
export const DEFAULT_MAX_GROUP_SIZE = 8

export const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
  7: 'Domingo',
}
