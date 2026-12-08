import { describe, expect, it } from 'vitest'
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@turma/shared'
import { deviceName, digestSummary, emailStatusFor, isDigestTime, pushStatusFor, quietUntil, reminderWindowsDue, vapidSubject, wantsReminder } from '../src/lib/channel-rules'

const TZ = 'America/Sao_Paulo' // UTC-3
const at = (iso: string) => new Date(iso)
const QUIET = { enabled: true, start: '22:00', end: '07:00' }

describe('e-mail: quem publica marca E o aluno não desligou', () => {
  it.each([
    [true, 'imediato', 'pending'],
    [true, 'resumo', 'digest'],
    [true, 'desligado', 'skipped'],
    [false, 'imediato', 'skipped'],
    [false, 'resumo', 'skipped'],
  ] as const)('publicador=%s, aluno=%s → %s', (publisher, mode, out) => {
    expect(emailStatusFor(publisher, mode)).toBe(out)
  })
})

describe('silêncio noturno (horário de Brasília)', () => {
  it('fora do intervalo → nada', () => {
    expect(quietUntil(at('2026-12-08T15:00:00Z'), QUIET, TZ)).toBeNull() // 12:00
    expect(quietUntil(at('2026-12-08T10:00:00Z'), QUIET, TZ)).toBeNull() // 07:00 em ponto
  })
  it('23:30 → segura até as 07:00 do dia seguinte', () => {
    expect(quietUntil(at('2026-12-09T02:30:00Z'), QUIET, TZ)?.toISOString()).toBe('2026-12-09T10:00:00.000Z')
  })
  it('02:00 (depois da meia-noite) → segura até as 07:00 do mesmo dia', () => {
    expect(quietUntil(at('2026-12-09T05:00:00Z'), QUIET, TZ)?.toISOString()).toBe('2026-12-09T10:00:00.000Z')
  })
  it('intervalo no mesmo dia (13:00–14:00) e desligado', () => {
    expect(quietUntil(at('2026-12-08T16:30:00Z'), { enabled: true, start: '13:00', end: '14:00' }, TZ)?.toISOString()).toBe('2026-12-08T17:00:00.000Z')
    expect(quietUntil(at('2026-12-09T02:30:00Z'), { ...QUIET, enabled: false }, TZ)).toBeNull()
  })
  it('push: desligado pela pessoa ou sem chaves → skipped; no silêncio → held', () => {
    const now = at('2026-12-09T02:30:00Z')
    expect(pushStatusFor({ wanted: false, configured: true, now, quiet: QUIET, timeZone: TZ })).toEqual({ status: 'skipped', after: null })
    expect(pushStatusFor({ wanted: true, configured: false, now, quiet: QUIET, timeZone: TZ })).toEqual({ status: 'skipped', after: null })
    expect(pushStatusFor({ wanted: true, configured: true, now, quiet: QUIET, timeZone: TZ })).toEqual({ status: 'held', after: at('2026-12-09T10:00:00Z') })
    expect(pushStatusFor({ wanted: true, configured: true, now: at('2026-12-08T15:00:00Z'), quiet: QUIET, timeZone: TZ })).toEqual({ status: 'pending', after: null })
  })
})

describe('lembretes à escolha', () => {
  const now = at('2026-12-08T10:30:00Z') // ter 08/12 07:30
  it('prova: 3 dias, 1 dia e manhã do dia', () => {
    expect(reminderWindowsDue(now, { ref: 'event', at: at('2026-12-10T11:00:00Z'), allDay: false }, TZ)).toEqual(['3d'])
    expect(reminderWindowsDue(now, { ref: 'event', at: at('2026-12-09T09:00:00Z'), allDay: false }, TZ)).toEqual(['1d'])
    // Prova hoje às 08:00: já passou das 07:00 → manhã do dia (e o de 1 dia, se ainda não saiu).
    expect(reminderWindowsDue(now, { ref: 'event', at: at('2026-12-08T11:00:00Z'), allDay: false }, TZ)).toEqual(['1d', 'manha'])
  })
  it('manhã do dia só a partir das 07:00 no fuso da turma', () => {
    expect(reminderWindowsDue(at('2026-12-08T09:30:00Z'), { ref: 'event', at: at('2026-12-08T14:00:00Z'), allDay: false }, TZ)).toEqual(['1d'])
  })
  it('evento de dia inteiro: manhã do dia vale até o fim do dia', () => {
    expect(reminderWindowsDue(at('2026-12-08T13:00:00Z'), { ref: 'event', at: at('2026-12-08T03:00:00Z'), allDay: true }, TZ)).toEqual(['manha'])
  })
  it('tarefa nunca tem 3 dias; nada para o que já passou', () => {
    expect(reminderWindowsDue(now, { ref: 'task', at: at('2026-12-10T02:59:00Z'), allDay: false }, TZ)).toEqual([])
    expect(reminderWindowsDue(now, { ref: 'task', at: at('2026-12-08T02:00:00Z'), allDay: false }, TZ)).toEqual([])
  })
  it('cada pessoa recebe só as janelas que escolheu', () => {
    const r = DEFAULT_NOTIFICATION_PREFERENCES.reminders
    expect(wantsReminder(r, 'event', '3d')).toBe(true)
    expect(wantsReminder(r, 'event', 'manha')).toBe(false)
    expect(wantsReminder({ ...r, task: ['manha'] }, 'task', 'manha')).toBe(true)
    expect(wantsReminder(r, 'task', 'manha')).toBe(false)
  })
})

describe('resumo diário', () => {
  it('sai a partir das 20:00 no fuso da turma', () => {
    expect(isDigestTime(at('2026-12-08T22:59:00Z'), TZ)).toBe(false) // 19:59
    expect(isDigestTime(at('2026-12-08T23:00:00Z'), TZ)).toBe(true) // 20:00
  })
  it('monta "Amanhã (qua 09/12): 3 aulas · Prova … · Tarefa … vence …" + avisos guardados', () => {
    const s = digestSummary({
      tomorrow: '2026-12-09',
      classes: 3,
      events: [{ type: 'prova', title: 'Prova de Anatomia', startsAt: at('2026-12-09T11:00:00Z'), allDay: false }],
      tasks: [{ title: 'Relatório', dueAt: at('2026-12-10T02:59:00Z') }],
      held: ['Tarefa nova: Ler cap. 3'],
      timeZone: TZ,
    })
    expect(s?.headline).toBe('Amanhã (qua 09/12): 3 aulas · Prova de Anatomia 08:00 · Relatório vence 23:59')
    expect(s?.lines).toEqual(['Tarefa nova: Ler cap. 3'])
  })
  it('nada amanhã e nada guardado → sem resumo', () => {
    expect(digestSummary({ tomorrow: '2026-12-09', classes: 0, events: [], tasks: [], held: [], timeZone: TZ })).toBeNull()
  })
  it('só avisos guardados → resumo com "Amanhã: nada na agenda"', () => {
    expect(digestSummary({ tomorrow: '2026-12-09', classes: 0, events: [], tasks: [], held: ['X'], timeZone: TZ })?.headline).toBe('Amanhã (qua 09/12): nada na agenda')
  })
})

describe('nome do aparelho (Configurações → aparelhos)', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', 'Android · Chrome'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1', 'iPhone · Safari'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0', 'Windows · Edge'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:133.0) Gecko/20100101 Firefox/133.0', 'Mac · Firefox'],
    ['Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36', 'Android · Samsung Internet'],
    [undefined, 'Aparelho'],
  ])('%s → %s', (ua, name) => {
    expect(deviceName(ua)).toBe(name)
  })
})

describe('remetente VAPID', () => {
  it('usa o configurado; senão o site (https); em desenvolvimento, mailto', () => {
    expect(vapidSubject('mailto:x@y.z', 'https://site')).toBe('mailto:x@y.z')
    expect(vapidSubject('', 'https://turma-medicina.vercel.app')).toBe('https://turma-medicina.vercel.app')
    expect(vapidSubject('', 'http://localhost:5173')).toBe('mailto:push@localhost')
  })
})
