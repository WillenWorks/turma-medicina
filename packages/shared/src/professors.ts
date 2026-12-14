// Contatos dos professores (spec 0021): WhatsApp e e-mail com a mensagem já escrita.

export const PROFESSOR_TITLES = ['professor', 'professora'] as const
export type ProfessorTitle = (typeof PROFESSOR_TITLES)[number]

export const MAX_PROFESSOR_EMAILS = 5

/**
 * Número de WhatsApp só com dígitos e DDI (padrão de wa.me). Aceita como as pessoas digitam:
 * "(49) 99999-1234", "49 9 9999 1234", "+55 49 99999-1234". Sem DDI, assume Brasil (55).
 * Devolve null se não parece um número.
 */
export function normalizeWhatsapp(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^0+/, '')
  if (/^\d{10,11}$/.test(digits)) return `55${digits}`
  if (/^55\d{10,11}$/.test(digits)) return digits
  if (!input.trim().startsWith('+')) return null
  return /^\d{8,15}$/.test(digits) ? digits : null
}

/** "5549999991234" → "(49) 99999-1234"; números de fora do Brasil ficam como "+DDI…". */
export function formatWhatsapp(digits: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digits)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${digits}`
}

/** Primeiro nome em caixa de título ("CHRISTIANO DE ..." → "Christiano"). */
function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? ''
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase()
}

/** Nome + último sobrenome do aluno, em caixa de título (o relatório vem em maiúsculas). */
function studentShortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const pick = parts.length > 1 ? [parts[0], parts.at(-1)] : parts
  return pick.map((p) => firstName(p ?? '')).join(' ')
}

export function professorMessage(input: { professorName: string; title: ProfessorTitle; studentName: string; disciplineName?: string | null }): string {
  const hello = `Olá, ${input.title} ${firstName(input.professorName)}.`
  const me = input.studentName.trim() ? ` Sou ${studentShortName(input.studentName)}` : ' Sou aluno(a) da turma de Medicina'
  const about = input.disciplineName ? ` e queria conversar sobre a disciplina ${input.disciplineName}.` : ' e queria conversar com você.'
  return `${hello}${me}${about}`
}

/** Abre a conversa com o número já escolhido e a mensagem pronta (a pessoa ainda revisa antes de enviar). */
export function professorWhatsappUrl(whatsapp: string, text: string): string {
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`
}

export function professorMailtoUrl(emails: string[], subject: string, body: string): string {
  return `mailto:${emails.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
