// Dados extraídos de "horários turma medicina.xlsx" e dos PDFs de divisão de turmas (2026/2).

export const TERM = { label: '2026/2', periodNumber: 1, startsOn: '2026-11-23', endsOn: null }

export const GROUPS = [
  { code: 'P1', name: '1º período', kind: 'periodo', parent: null, externalCode: '10001', sortOrder: 0 },
  { code: 'A', name: 'Turma A', kind: 'turma', parent: 'P1', externalCode: null, sortOrder: 10 },
  { code: 'A1', name: 'Subturma A1', kind: 'subturma', parent: 'A', externalCode: '10001A1', sortOrder: 11 },
  { code: 'A2', name: 'Subturma A2', kind: 'subturma', parent: 'A', externalCode: '10001A2', sortOrder: 12 },
  { code: 'B', name: 'Turma B', kind: 'turma', parent: 'P1', externalCode: null, sortOrder: 20 },
  { code: 'B1', name: 'Subturma B1', kind: 'subturma', parent: 'B', externalCode: '10001B1', sortOrder: 21 },
  { code: 'B2', name: 'Subturma B2', kind: 'subturma', parent: 'B', externalCode: '10001B2', sortOrder: 22 },
] as const

/** professors: [nome, código da turma/subturma ou null = todos] */
export const DISCIPLINES: {
  code: string
  name: string
  shortName: string
  color: string
  professors: [string, string | null][]
}[] = [
  { code: 'EN15', name: 'Anatomia Humana', shortName: 'Anatomia', color: '#B4532A', professors: [['Susan Bezerra Chaves Carsten', null]] },
  { code: 'EN120', name: 'Embriologia Humana', shortName: 'Embriologia', color: '#8E5BA8', professors: [['Alexandre Antunes Ribeiro Filho', null]] },
  { code: 'N40206', name: 'Histologia Humana', shortName: 'Histologia', color: '#C2577A', professors: [['Daniely Neckel Rosini', null]] },
  { code: 'MED02', name: 'Fisiologia Humana Integrada I', shortName: 'Fisiologia', color: '#2E6FB0', professors: [['Christiano de Figueiredo Spindler', null]] },
  { code: 'MED03', name: 'Bases Celulares e Moleculares I', shortName: 'Bases Celulares', color: '#3F8F5A', professors: [['Gabriella Bassi das Neves', null]] },
  { code: 'MED04', name: 'Introdução à Medicina e Inovação em Saúde', shortName: 'Intro. Medicina', color: '#0F5A48', professors: [['João Pedro Gaio Meireles Rosado', null]] },
  {
    code: 'MED05',
    name: 'Habilidades Clínicas e Atitudes I',
    shortName: 'Habilidades',
    color: '#1F8A74',
    professors: [['Priscila Filomena Rodrigues Palma', 'A'], ['Eduardo de Souza Andrade', 'B']],
  },
  { code: 'MED06', name: 'Integração Ensino-Serviço-Comunidade I', shortName: 'IESC', color: '#9A7B1C', professors: [['Andreia Valeria de Souza Miranda', null]] },
  { code: 'MED07', name: 'Inglês para Comunicação Médica e Acadêmica I', shortName: 'Inglês', color: '#5B6B7A', professors: [['Robson Vandré da Cruz', null]] },
  { code: 'MED08', name: 'Desenvolvimento Profissional I: Formação Científica e MBE', shortName: 'Desenv. Profissional', color: '#6D4C41', professors: [['Igor Salmoria', null]] },
  {
    code: 'MED09',
    name: 'Integração de Saberes e Práticas em Saúde I (Tutoria/PBL)',
    shortName: 'Integração (PBL)',
    color: '#C9A227',
    professors: [['Daniela Rosa de Oliveira', 'A1'], ['Daniela Rosa de Oliveira', 'B1'], ['Natiele da Silva Galvan', 'A2'], ['Natiele da Silva Galvan', 'B2']],
  },
  { code: 'MED101', name: 'Atividade Curricular de Extensão I', shortName: 'Extensão', color: '#2F7F86', professors: [['Fabiana Medeiros Branco', null]] },
]
