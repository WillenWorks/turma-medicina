// Horário oficial "FACVEST Medicina 1º período — Horário unificado dos docentes", versão 23/11/2026.
// group: null = todo o período; 'A'/'B' = turma; 'A1'... = subturma. Horários locais (America/Sao_Paulo).

export const SCHEDULE_SOURCE = 'horario-2026-11-23'
export const SCHEDULE_VALID_FROM = '2026-11-23'

type Kind = 'teorica' | 'pratica' | 'tutoria' | 'area_verde' | 'outro'

export interface SeedSlot {
  weekday: 1 | 2 | 3 | 4 | 5
  start: string
  end: string
  discipline: string | null
  group: string | null
  professor: string | null
  kind: Kind
  notes?: string
}

const SUSAN = 'Susan Bezerra Chaves Carsten'
const PRISCILA = 'Priscila Filomena Rodrigues Palma'
const EDUARDO = 'Eduardo de Souza Andrade'
const DANIELA = 'Daniela Rosa de Oliveira'
const NATIELE = 'Natiele da Silva Galvan'
const verde = (weekday: SeedSlot['weekday'], start: string, end: string, group: string | null): SeedSlot => ({
  weekday,
  start,
  end,
  discipline: null,
  group,
  professor: null,
  kind: 'area_verde',
})

export const SCHEDULE: SeedSlot[] = [
  // Segunda
  { weekday: 1, start: '08:00', end: '10:00', discipline: 'MED09', group: 'A1', professor: DANIELA, kind: 'tutoria' },
  { weekday: 1, start: '08:00', end: '10:00', discipline: 'MED09', group: 'A2', professor: NATIELE, kind: 'tutoria' },
  verde(1, '08:00', '10:00', 'B'),
  verde(1, '10:15', '12:15', 'A'),
  { weekday: 1, start: '10:15', end: '12:15', discipline: 'MED09', group: 'B1', professor: DANIELA, kind: 'tutoria' },
  { weekday: 1, start: '10:15', end: '12:15', discipline: 'MED09', group: 'B2', professor: NATIELE, kind: 'tutoria' },
  { weekday: 1, start: '14:00', end: '15:00', discipline: 'EN120', group: 'A', professor: 'Alexandre Antunes Ribeiro Filho', kind: 'teorica' },
  { weekday: 1, start: '15:00', end: '16:00', discipline: 'EN120', group: 'B', professor: 'Alexandre Antunes Ribeiro Filho', kind: 'teorica' },
  { weekday: 1, start: '16:15', end: '17:15', discipline: 'MED07', group: null, professor: 'Robson Vandré da Cruz', kind: 'teorica' },
  verde(1, '17:15', '18:15', null),

  // Terça
  { weekday: 2, start: '08:00', end: '09:00', discipline: 'EN15', group: null, professor: SUSAN, kind: 'teorica' },
  verde(2, '09:00', '10:00', 'A'),
  { weekday: 2, start: '09:00', end: '10:00', discipline: 'EN15', group: 'B', professor: SUSAN, kind: 'pratica' },
  { weekday: 2, start: '10:15', end: '12:15', discipline: 'MED05', group: 'A1', professor: PRISCILA, kind: 'pratica' },
  { weekday: 2, start: '10:15', end: '11:15', discipline: 'EN15', group: 'B', professor: SUSAN, kind: 'pratica' },
  verde(2, '11:15', '12:15', 'B'),
  { weekday: 2, start: '14:00', end: '16:00', discipline: 'MED02', group: null, professor: 'Christiano de Figueiredo Spindler', kind: 'teorica' },
  { weekday: 2, start: '16:15', end: '18:15', discipline: 'MED02', group: null, professor: 'Christiano de Figueiredo Spindler', kind: 'teorica' },
  { weekday: 2, start: '18:15', end: '20:15', discipline: 'MED05', group: 'A2', professor: PRISCILA, kind: 'pratica' },

  // Quarta
  { weekday: 3, start: '08:00', end: '09:00', discipline: 'EN15', group: null, professor: SUSAN, kind: 'teorica' },
  { weekday: 3, start: '09:00', end: '10:00', discipline: 'EN15', group: 'A', professor: SUSAN, kind: 'pratica' },
  verde(3, '09:00', '10:00', 'B'),
  { weekday: 3, start: '10:15', end: '11:15', discipline: 'EN15', group: 'A', professor: SUSAN, kind: 'pratica' },
  verde(3, '11:15', '12:15', 'A'),
  { weekday: 3, start: '10:15', end: '12:15', discipline: 'MED05', group: 'B1', professor: EDUARDO, kind: 'pratica' },
  { weekday: 3, start: '14:00', end: '16:00', discipline: 'MED03', group: null, professor: 'Gabriella Bassi das Neves', kind: 'teorica' },
  verde(3, '16:15', '18:15', null),
  { weekday: 3, start: '18:15', end: '20:15', discipline: 'MED05', group: 'B2', professor: EDUARDO, kind: 'pratica' },

  // Quinta
  { weekday: 4, start: '08:00', end: '10:00', discipline: 'MED101', group: null, professor: 'Fabiana Medeiros Branco', kind: 'teorica' },
  { weekday: 4, start: '10:15', end: '12:45', discipline: 'MED101', group: null, professor: 'Fabiana Medeiros Branco', kind: 'teorica', notes: 'Até às 12h45; almoço 12h45–14h.' },
  { weekday: 4, start: '14:00', end: '15:00', discipline: 'MED03', group: 'A', professor: 'Gabriella Bassi das Neves', kind: 'teorica' },
  { weekday: 4, start: '15:00', end: '16:00', discipline: 'MED03', group: 'B', professor: 'Gabriella Bassi das Neves', kind: 'teorica' },
  { weekday: 4, start: '16:15', end: '18:15', discipline: 'MED08', group: null, professor: 'Igor Salmoria', kind: 'teorica' },

  // Sexta
  { weekday: 5, start: '08:00', end: '10:00', discipline: 'MED04', group: null, professor: 'João Pedro Gaio Meireles Rosado', kind: 'teorica' },
  { weekday: 5, start: '10:15', end: '11:15', discipline: 'N40206', group: 'A', professor: 'Daniely Neckel Rosini', kind: 'pratica', notes: 'Teórico/prática.' },
  { weekday: 5, start: '11:15', end: '12:15', discipline: 'N40206', group: 'B', professor: 'Daniely Neckel Rosini', kind: 'pratica', notes: 'Teórico/prática.' },
  { weekday: 5, start: '14:00', end: '16:00', discipline: 'MED06', group: null, professor: 'Andreia Valeria de Souza Miranda', kind: 'teorica' },
  { weekday: 5, start: '16:15', end: '17:15', discipline: 'MED06', group: null, professor: 'Andreia Valeria de Souza Miranda', kind: 'teorica' },
  verde(5, '17:15', '18:15', null),
]
