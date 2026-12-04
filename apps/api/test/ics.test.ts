import { describe, expect, it } from 'vitest'
import { buildIcs, escapeIcsText, foldLine } from '../src/lib/ics'

const NOW = new Date('2026-12-04T15:00:00Z')

describe('escapeIcsText', () => {
  it('escapa vírgula, ponto e vírgula, barra e quebra de linha', () => {
    expect(escapeIcsText('Anatomia; prática, A\\B\nlevar jaleco')).toBe('Anatomia\\; prática\\, A\\\\B\\nlevar jaleco')
  })
})

describe('foldLine', () => {
  it('quebra linhas acima de 75 bytes com CRLF + espaço', () => {
    const folded = foldLine('DESCRIPTION:' + 'x'.repeat(100))
    const parts = folded.split('\r\n')
    expect(parts.length).toBe(2)
    expect(Buffer.byteLength(parts[0] ?? '')).toBeLessThanOrEqual(75)
    expect(parts[1]?.startsWith(' ')).toBe(true)
  })
  it('não corta caractere acentuado no meio', () => {
    const folded = foldLine('SUMMARY:' + 'ç'.repeat(60))
    expect(folded.split('\r\n').every((p) => !p.includes('\uFFFD'))).toBe(true)
    expect(folded.replace(/\r\n /g, '')).toBe('SUMMARY:' + 'ç'.repeat(60))
  })
})

describe('buildIcs', () => {
  const ics = buildIcs({
    name: 'Medicina — Willen',
    now: NOW,
    events: [
      {
        uid: 's1:2026-12-07',
        title: 'Embriologia Humana',
        start: new Date('2026-12-07T17:00:00Z'),
        end: new Date('2026-12-07T18:00:00Z'),
        allDay: false,
        location: 'Lab. Morfologia',
        description: 'Prof. Alexandre',
        cancelled: true,
      },
      { uid: 'e1', title: 'Feriado', start: new Date('2026-12-25T03:00:00Z'), end: null, allDay: true, location: null, description: null, cancelled: false },
    ],
  })

  it('gera um VCALENDAR válido com CRLF', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
    expect(ics.split('\r\n').filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2)
  })
  it('usa UTC, UID estável, local e status cancelado', () => {
    expect(ics).toContain('UID:s1:2026-12-07@turma-medicina')
    expect(ics).toContain('DTSTART:20261207T170000Z')
    expect(ics).toContain('DTEND:20261207T180000Z')
    expect(ics).toContain('LOCATION:Lab. Morfologia')
    expect(ics).toContain('STATUS:CANCELLED')
    expect(ics).toContain('DTSTAMP:20261204T150000Z')
  })
  it('evento de dia inteiro usa DATE local', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261225')
    expect(ics).toContain('DTEND;VALUE=DATE:20261226')
  })
})
