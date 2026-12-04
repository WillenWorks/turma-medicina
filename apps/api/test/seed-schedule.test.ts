import { describe, expect, it } from 'vitest'
import { DISCIPLINES, GROUPS } from '../src/db/seed-data'
import { SCHEDULE } from '../src/db/seed-schedule'
import { groupScope } from '../src/managers/agenda-manager'

const groups = GROUPS.map((g) => ({ id: g.code, parentId: g.parent }))
const SUBTURMAS = ['A1', 'A2', 'B1', 'B2']

describe('grade 23/11', () => {
  it('só usa disciplinas, turmas e professores cadastrados', () => {
    for (const s of SCHEDULE) {
      if (s.group) expect(GROUPS.map((g) => g.code)).toContain(s.group)
      if (s.discipline) {
        const d = DISCIPLINES.find((x) => x.code === s.discipline)
        expect(d, s.discipline).toBeDefined()
        expect(d?.professors.map(([name]) => name)).toContain(s.professor)
      }
    }
  })

  it.each(SUBTURMAS)('a subturma %s nunca tem duas atividades ao mesmo tempo', (code) => {
    const scope = groupScope([code], groups)
    const mine = SCHEDULE.filter((s) => s.group === null || scope.has(s.group))
    for (const a of mine) {
      for (const b of mine) {
        if (a === b || a.weekday !== b.weekday) continue
        const overlap = a.start < b.end && b.start < a.end
        expect(overlap, `${code}: ${a.discipline ?? 'verde'} ${a.start} x ${b.discipline ?? 'verde'} ${b.start} (dia ${a.weekday})`).toBe(false)
      }
    }
  })

  it('todas as subturmas têm Habilidades Clínicas e tutoria de Integração uma vez por semana', () => {
    for (const code of SUBTURMAS) {
      expect(SCHEDULE.filter((s) => s.discipline === 'MED05' && s.group === code)).toHaveLength(1)
      expect(SCHEDULE.filter((s) => s.discipline === 'MED09' && s.group === code)).toHaveLength(1)
    }
  })

  it('início sempre antes do fim', () => {
    for (const s of SCHEDULE) expect(s.start < s.end, `${s.discipline} ${s.start}`).toBe(true)
  })
})
