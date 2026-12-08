export type Segment = { text: string; href?: string }

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi
const TRAILING = /[.,;:!?)\]}'"]+$/

/** Quebra o texto em pedaços, marcando os links http(s) — nunca outro esquema (ex.: javascript:). */
export function linkify(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(URL_PATTERN)) {
    const raw = m[0].replace(TRAILING, '')
    const start = m.index
    if (start > last) out.push({ text: text.slice(last, start) })
    out.push({ text: raw, href: raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw })
    last = start + raw.length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
