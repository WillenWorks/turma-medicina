import { describe, expect, it } from 'vitest'
import { formatWhatsapp, normalizeWhatsapp, professorMailtoUrl, professorMessage, professorWhatsappUrl } from '@turma/shared'
import { saveProfessorRequest } from '@turma/shared/schemas'
import { diffLinks } from '../src/lib/professor-rules'

describe('WhatsApp do professor', () => {
  it('aceita o número como as pessoas digitam e guarda com DDI', () => {
    expect(normalizeWhatsapp('(49) 99999-1234')).toBe('5549999991234')
    expect(normalizeWhatsapp('49 9 9999 1234')).toBe('5549999991234')
    expect(normalizeWhatsapp('+55 49 99999-1234')).toBe('5549999991234')
    expect(normalizeWhatsapp('5549999991234')).toBe('5549999991234')
    expect(normalizeWhatsapp('(49) 3222-1234')).toBe('554932221234')
    expect(normalizeWhatsapp('+351 912 345 678')).toBe('351912345678')
  })

  it('recusa o que não é número de telefone', () => {
    expect(normalizeWhatsapp('')).toBeNull()
    expect(normalizeWhatsapp('99999-1234')).toBeNull()
    expect(normalizeWhatsapp('abc')).toBeNull()
    expect(normalizeWhatsapp('351912345678')).toBeNull() // sem "+" e sem cara de número brasileiro
  })

  it('mostra no formato brasileiro', () => {
    expect(formatWhatsapp('5549999991234')).toBe('(49) 99999-1234')
    expect(formatWhatsapp('554932221234')).toBe('(49) 3222-1234')
    expect(formatWhatsapp('351912345678')).toBe('+351912345678')
  })
})

describe('mensagem pronta', () => {
  it('usa o tratamento, o primeiro nome do professor, o nome do aluno e a disciplina do clique', () => {
    expect(
      professorMessage({ professorName: 'CHRISTIANO DE FIGUEIREDO SPINDLER', title: 'professor', studentName: 'MARIA EDUARDA DA SILVA', disciplineName: 'Fisiologia Humana Integrada I' }),
    ).toBe('Olá, professor Christiano. Sou Maria Silva e queria conversar sobre a disciplina Fisiologia Humana Integrada I.')
    expect(professorMessage({ professorName: 'Susan Bezerra Chaves Carsten', title: 'professora', studentName: 'Ana', disciplineName: 'Anatomia Humana' })).toBe(
      'Olá, professora Susan. Sou Ana e queria conversar sobre a disciplina Anatomia Humana.',
    )
  })

  it('sem disciplina no contexto, fica genérica', () => {
    expect(professorMessage({ professorName: 'Igor Salmoria', title: 'professor', studentName: 'Ana Souza' })).toBe('Olá, professor Igor. Sou Ana Souza e queria conversar com você.')
  })

  it('links do WhatsApp e do e-mail levam a mensagem codificada', () => {
    expect(professorWhatsappUrl('5549999991234', 'Olá, tudo bem?')).toBe('https://wa.me/5549999991234?text=Ol%C3%A1%2C%20tudo%20bem%3F')
    expect(professorMailtoUrl(['a@unifacvest.edu.br', 'b@unifacvest.edu.br'], 'Anatomia', 'Oi & tchau')).toBe(
      'mailto:a@unifacvest.edu.br,b@unifacvest.edu.br?subject=Anatomia&body=Oi%20%26%20tchau',
    )
  })
})

describe('cadastro do professor', () => {
  it('normaliza e-mails (minúsculas, sem repetidos) e o WhatsApp', () => {
    const r = saveProfessorRequest.parse({ name: ' Fulano de Tal ', emails: ['Prof.X@Unifacvest.edu.br', 'prof.x@unifacvest.edu.br'], whatsapp: '(49) 99999-1234' })
    expect(r).toEqual({ name: 'Fulano de Tal', title: 'professor', emails: ['prof.x@unifacvest.edu.br'], whatsapp: '5549999991234' })
  })

  it('WhatsApp vazio vira null; inválido é recusado', () => {
    expect(saveProfessorRequest.parse({ name: 'Fulano', whatsapp: '' }).whatsapp).toBeNull()
    expect(saveProfessorRequest.safeParse({ name: 'Fulano', whatsapp: '1234' }).success).toBe(false)
    expect(saveProfessorRequest.safeParse({ name: 'Fulano', emails: ['não é e-mail'] }).success).toBe(false)
  })
})

describe('vínculos com disciplinas', () => {
  const d1 = 'd1'
  const d2 = 'd2'
  it('mantém os que continuam, cria os novos e tira os que saíram', () => {
    const current = [
      { id: 'x1', disciplineId: d1, groupId: null },
      { id: 'x2', disciplineId: d2, groupId: 'A' },
    ]
    expect(diffLinks(current, [{ disciplineId: d1, groupId: null }, { disciplineId: d2, groupId: 'B' }])).toEqual({
      add: [{ disciplineId: d2, groupId: 'B' }],
      removeIds: ['x2'],
    })
  })

  it('repetidos contam uma vez; duplicata antiga no banco sai', () => {
    const current = [
      { id: 'x1', disciplineId: d1, groupId: null },
      { id: 'x2', disciplineId: d1, groupId: null },
    ]
    expect(diffLinks(current, [{ disciplineId: d1, groupId: null }, { disciplineId: d1, groupId: null }])).toEqual({ add: [], removeIds: ['x2'] })
  })

  it('lista vazia tira tudo', () => {
    expect(diffLinks([{ id: 'x1', disciplineId: d1, groupId: null }], [])).toEqual({ add: [], removeIds: ['x1'] })
  })
})
