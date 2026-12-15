import { createHash } from 'node:crypto'

/** Marca da turma (spec 0026): cor e brasão/logo próprios. Regras puras. */

export const MAX_LOGO_BYTES = 200 * 1024
const COLOR_RE = /^#[0-9a-fA-F]{6}$/
const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/

export function validColor(color: string): boolean {
  return COLOR_RE.test(color)
}

export interface Logo {
  mime: 'image/png' | 'image/jpeg' | 'image/webp'
  bytes: Buffer
}

/** Só PNG, JPEG e WebP (nada de SVG: pode carregar script). Confere a assinatura do arquivo, não só o tipo declarado. */
export function parseLogo(dataUrl: string): Logo | 'formato' | 'tamanho' {
  const m = DATA_URL_RE.exec(dataUrl.trim())
  if (!m) return 'formato'
  const mime = m[1] as Logo['mime']
  const bytes = Buffer.from(m[2]!, 'base64')
  if (bytes.length === 0) return 'formato'
  if (bytes.length > MAX_LOGO_BYTES) return 'tamanho'
  const sig = bytes.subarray(0, 12)
  const ok =
    (mime === 'image/png' && sig.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
    (mime === 'image/jpeg' && sig[0] === 0xff && sig[1] === 0xd8 && sig[2] === 0xff) ||
    (mime === 'image/webp' && sig.subarray(0, 4).toString('ascii') === 'RIFF' && sig.subarray(8, 12).toString('ascii') === 'WEBP')
  return ok ? { mime, bytes } : 'formato'
}

/** Versão curta do logo para o link (o navegador guarda em cache e troca quando o logo muda). */
export function logoVersion(dataUrl: string): string {
  return createHash('sha256').update(dataUrl).digest('hex').slice(0, 12)
}

/** Iniciais para o brasão padrão das turmas sem logo ("Medicina Uniplac 2027" → "MU"). */
export function initials(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w && !/^\d+$/.test(w) && !['de', 'da', 'do', 'das', 'dos', 'e', 'turma'].includes(w.toLowerCase()))
  const letters = words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
  // Só número ("Turma 21"): o número é o que identifica.
  return letters || /\d{1,3}/.exec(name)?.[0] || name.trim().slice(0, 2).toUpperCase() || 'T'
}
