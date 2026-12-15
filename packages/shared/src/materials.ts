/** Materiais (spec 0009): categorias e regras de upload compartilhadas pelo site (validação antes de enviar) e pela API. */

export const MATERIAL_CATEGORIES = ['pastas', 'livros', 'slides', 'listas', 'resumos', 'roteiros', 'outros'] as const
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number]

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  pastas: 'Pastas do Drive',
  livros: 'Livros',
  slides: 'Slides',
  listas: 'Listas de exercícios',
  resumos: 'Resumos',
  roteiros: 'Roteiros de aula prática',
  outros: 'Outros',
}

/** Ordem na página da disciplina: pastas do Drive (onde ficam os livros) primeiro. */
export const MATERIAL_CATEGORY_ORDER: readonly MaterialCategory[] = MATERIAL_CATEGORIES

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/** Tipo (MIME) → extensões aceitas. Livros e vídeos ficam no Drive, por link. */
const UPLOAD_TYPES: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.ms-powerpoint': ['ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
  'application/vnd.ms-excel': ['xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'text/plain': ['txt'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
}

export const UPLOAD_ACCEPT = Object.entries(UPLOAD_TYPES)
  .flatMap(([mime, exts]) => [mime, ...exts.map((e) => `.${e}`)])
  .join(',')

const extensionOf = (name: string) => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? ''

/** Tipo efetivo: o informado pelo navegador ou, se vier vazio/genérico, o deduzido pela extensão. */
export function uploadMimeType(file: { name: string; type: string }): string | null {
  if (file.type && UPLOAD_TYPES[file.type]) return file.type
  if (file.type && file.type !== 'application/octet-stream') return null
  const ext = extensionOf(file.name)
  return Object.entries(UPLOAD_TYPES).find(([, exts]) => exts.includes(ext))?.[0] ?? null
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** Mensagem de erro pronta para a tela, ou null se o arquivo pode subir. */
export function checkUpload(file: { name: string; size: number; type: string }): string | null {
  if (file.size <= 0) return 'Arquivo vazio.'
  if (!uploadMimeType(file)) return 'Tipo de arquivo não aceito. Use PDF, Word, PowerPoint, Excel, texto ou imagem (JPG/PNG).'
  if (file.size > MAX_UPLOAD_BYTES) {
    return `Arquivo grande (${formatBytes(file.size)}). O limite é ${formatBytes(MAX_UPLOAD_BYTES)} — suba no Drive da turma e cole o link aqui.`
  }
  return null
}

const MAX_STEM = 80

/** Nome seguro para o caminho no bucket: sem acentos, espaços, barras ou pontos extras. */
export function safeFileName(name: string): string {
  const ext = extensionOf(name)
  const stem = (ext ? name.slice(0, -(ext.length + 1)) : name)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_STEM)
    .replace(/-+$/, '')
  return `${stem || 'arquivo'}${ext ? `.${ext}` : ''}`
}

/** Anexo do mural (spec 0031): pasta própria, fora da cota de Materiais. */
export const wallStoragePathFor = (uniqueId: string, fileName: string) => `mural/${uniqueId}-${safeFileName(fileName)}`

export const isImageMime = (mime: string) => mime === 'image/jpeg' || mime === 'image/png'

export const storagePathFor = (disciplineId: string | null, uniqueId: string, fileName: string) =>
  `${disciplineId ?? 'geral'}/${uniqueId}-${safeFileName(fileName)}`
