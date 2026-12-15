/**
 * Montar a turma pelo site (spec 0024): regras puras de disciplinas e da importação de alunos por planilha.
 */

export const MAX_IMPORT_ROWS = 400

/** Paleta das disciplinas novas (mesmo tom das do t1). */
export const DISCIPLINE_PALETTE = ['#B4532A', '#8E5BA8', '#C2577A', '#2E6FB0', '#2F855A', '#B7791F', '#2C7A7B', '#9B2C2C', '#4C51BF', '#718096']

const CODE_RE = /^[A-Z0-9][A-Z0-9-]{0,15}$/
const COLOR_RE = /^#[0-9a-fA-F]{6}$/

export interface DisciplineInput {
  code: string
  name: string
  shortName?: string | null
  color?: string | null
}

export type DisciplineProblem = 'codigo' | 'nome' | 'nome_curto' | 'cor'

export function normalizeDiscipline(input: DisciplineInput, usedColors: string[]): { code: string; name: string; shortName: string; color: string } {
  const name = input.name.trim().replace(/\s+/g, ' ')
  const shortName = (input.shortName ?? '').trim() || (name.split(' ')[0] ?? '')
  const color = (input.color ?? '').trim() || nextColor(usedColors)
  return { code: input.code.trim().toUpperCase(), name, shortName, color: color.toUpperCase() }
}

export function validateDiscipline(d: { code: string; name: string; shortName: string; color: string }): DisciplineProblem[] {
  const p: DisciplineProblem[] = []
  if (!CODE_RE.test(d.code)) p.push('codigo')
  if (!d.name || d.name.length > 120) p.push('nome')
  if (!d.shortName || d.shortName.length > 24) p.push('nome_curto')
  if (!COLOR_RE.test(d.color)) p.push('cor')
  return p
}

/** Primeira cor da paleta ainda não usada; se todas foram usadas, recomeça. */
export function nextColor(used: string[]): string {
  const set = new Set(used.map((c) => c.toUpperCase()))
  return DISCIPLINE_PALETTE.find((c) => !set.has(c)) ?? DISCIPLINE_PALETTE[used.length % DISCIPLINE_PALETTE.length]!
}

// ---------- Importação de alunos ----------

export interface RosterRow {
  line: number
  codigo: string
  nome: string
  turma: string
  subturma: string
  situacao: string
}

export type RowProblem = 'sem_codigo' | 'codigo_invalido' | 'sem_nome' | 'codigo_repetido' | 'turma_inexistente' | 'subturma_inexistente'

const HEADER_ALIASES: Record<string, keyof Omit<RosterRow, 'line'>> = {
  codigo: 'codigo',
  matricula: 'codigo',
  'codigo de matricula': 'codigo',
  nome: 'nome',
  aluno: 'nome',
  'nome do aluno': 'nome',
  turma: 'turma',
  subturma: 'subturma',
  situacao: 'situacao',
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Tabulação (colado do Excel/Planilhas) > ponto e vírgula (CSV do Excel em português) > vírgula. */
export function detectSeparator(headerLine: string): '\t' | ';' | ',' {
  if (headerLine.includes('\t')) return '\t'
  if (headerLine.includes(';')) return ';'
  return ','
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"'
        i++
      } else quoted = !quoted
    } else if (ch === sep && !quoted) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

export type ParseResult = { ok: true; rows: RosterRow[] } | { ok: false; error: string }

export function parseRoster(text: string): ParseResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  const headerIndex = lines.findIndex((l) => l.trim() !== '')
  if (headerIndex < 0) return { ok: false, error: 'A planilha está vazia.' }
  const sep = detectSeparator(lines[headerIndex]!)
  const header = splitLine(lines[headerIndex]!, sep).map((h) => HEADER_ALIASES[fold(h)] ?? null)
  if (!header.includes('codigo') || !header.includes('nome')) {
    return { ok: false, error: 'A primeira linha precisa ter os títulos das colunas, com pelo menos "codigo" (ou "matricula") e "nome".' }
  }
  const rows: RosterRow[] = []
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const raw = lines[i]!
    if (raw.trim() === '') continue
    const cells = splitLine(raw, sep)
    const row: RosterRow = { line: i + 1, codigo: '', nome: '', turma: '', subturma: '', situacao: '' }
    header.forEach((key, j) => {
      if (key) row[key] = cells[j] ?? ''
    })
    row.nome = row.nome.replace(/\s+/g, ' ')
    row.turma = row.turma.toUpperCase()
    row.subturma = row.subturma.toUpperCase()
    row.situacao = (row.situacao || 'CURSANDO').toUpperCase()
    rows.push(row)
  }
  if (rows.length === 0) return { ok: false, error: 'Nenhum aluno abaixo da linha de títulos.' }
  if (rows.length > MAX_IMPORT_ROWS) return { ok: false, error: `No máximo ${MAX_IMPORT_ROWS} alunos por importação.` }
  return { ok: true, rows }
}

/** Problemas de cada linha (índice = posição em rows). `groups` = códigos de turma/subturma do período atual. */
export function validateRoster(rows: RosterRow[], groups: { turmas: Set<string>; subturmas: Set<string> }): RowProblem[][] {
  const count = new Map<string, number>()
  for (const r of rows) if (r.codigo) count.set(r.codigo, (count.get(r.codigo) ?? 0) + 1)
  return rows.map((r) => {
    const p: RowProblem[] = []
    if (!r.codigo) p.push('sem_codigo')
    else if (!/^[A-Za-z0-9.\-/]{1,20}$/.test(r.codigo)) p.push('codigo_invalido')
    else if ((count.get(r.codigo) ?? 0) > 1) p.push('codigo_repetido')
    if (!r.nome) p.push('sem_nome')
    if (r.turma && !groups.turmas.has(r.turma)) p.push('turma_inexistente')
    if (r.subturma && !groups.subturmas.has(r.subturma)) p.push('subturma_inexistente')
    return p
  })
}
