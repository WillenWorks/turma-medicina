import { addDays, APP_TIMEZONE, localDateInZone } from '@turma/shared'

// Formato iCalendar (RFC 5545): linhas com CRLF, no máximo 75 bytes, texto escapado.

export interface IcsEvent {
  uid: string
  title: string
  start: Date
  end: Date | null
  allDay: boolean
  location: string | null
  description: string | null
  cancelled: boolean
}

const MAX_LINE_BYTES = 75
const UID_DOMAIN = 'turma-medicina'

export function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Quebra a linha em pedaços de até 75 bytes sem partir caracteres multibyte (acentos). */
export function foldLine(line: string): string {
  const parts: string[] = []
  let current = ''
  let bytes = 0
  for (const char of line) {
    const size = Buffer.byteLength(char)
    const limit = parts.length === 0 ? MAX_LINE_BYTES : MAX_LINE_BYTES - 1
    if (bytes + size > limit) {
      parts.push(current)
      current = ''
      bytes = 0
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const localDate = (d: Date) => localDateInZone(d, APP_TIMEZONE).replace(/-/g, '')

export function buildIcs(input: { name: string; now: Date; events: IcsEvent[] }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Turma Medicina Unifacvest//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(input.name)}`,
    `X-WR-TIMEZONE:${APP_TIMEZONE}`,
  ]
  for (const e of input.events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@${UID_DOMAIN}`, `DTSTAMP:${utcStamp(input.now)}`)
    if (e.allDay) {
      const day = localDateInZone(e.start, APP_TIMEZONE)
      lines.push(`DTSTART;VALUE=DATE:${localDate(e.start)}`, `DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, '')}`)
    } else {
      lines.push(`DTSTART:${utcStamp(e.start)}`)
      if (e.end) {
        lines.push(`DTEND:${utcStamp(e.end)}`)
      }
    }
    lines.push(`SUMMARY:${escapeIcsText(e.title)}`)
    if (e.location) {
      lines.push(`LOCATION:${escapeIcsText(e.location)}`)
    }
    if (e.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(e.description)}`)
    }
    lines.push(`STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
