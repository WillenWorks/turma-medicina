// Compartilhamento manual no WhatsApp (sem API paga e sem bibliotecas não oficiais).

const MAX_BODY = 500

export function whatsappText(input: { title: string; when?: string | null; body?: string | null; link?: string | null }): string {
  const body = input.body && input.body.length > MAX_BODY ? `${input.body.slice(0, MAX_BODY - 1)}…` : input.body
  const lines = [`*${input.title}*`]
  if (input.when) lines.push(`📅 ${input.when}`)
  if (body) lines.push(body)
  if (input.link) lines.push('', `🔗 ${input.link}`)
  return lines.join('\n')
}

/** Abre o WhatsApp (app ou web) com o texto pronto; a pessoa escolhe o grupo. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
