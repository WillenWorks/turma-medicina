import { FileImage, FileSpreadsheet, FileText, Loader2, Paperclip, Presentation, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { checkUpload, formatBytes, UPLOAD_ACCEPT, type WallAttachmentItem } from '@turma/shared'
import { WALL_ATTACHMENTS_MAX } from '@turma/shared/schemas'
import { api } from '../../lib/api'
import { uploadFile } from '../../lib/upload'

/** Anexos do mural (spec 0031): envio direto para o armazenamento privado e exibição para os membros. */

interface Pending {
  key: string
  name: string
  size: number
  progress: number
  id: string | null
  error: string | null
}

/** Estado dos anexos de uma caixa de postagem: envia cada arquivo assim que é escolhido. */
export function useAttachmentUploads(space: string) {
  const [items, setItems] = useState<Pending[]>([])
  const patch = (key: string, p: Partial<Pending>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i)))

  async function add(files: FileList | File[]) {
    const room = WALL_ATTACHMENTS_MAX - items.length
    for (const file of Array.from(files).slice(0, Math.max(0, room))) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`
      const problem = checkUpload(file)
      setItems((list) => [...list, { key, name: file.name, size: file.size, progress: 0, id: null, error: problem }])
      if (problem) continue
      try {
        const target = await api.post<{ id: string; url: string; headers: Record<string, string> }>('/walls/attachments/upload-url', {
          space,
          fileName: file.name,
          sizeBytes: file.size,
          mimeType: file.type,
        })
        await uploadFile(target.url, target.headers, file, (progress) => patch(key, { progress }))
        patch(key, { id: target.id, progress: 100 })
      } catch (err) {
        patch(key, { error: err instanceof Error ? err.message : 'O envio falhou.' })
      }
    }
  }

  return {
    items,
    add,
    remove: (key: string) => setItems((list) => list.filter((i) => i.key !== key)),
    clear: () => setItems([]),
    ids: items.filter((i) => i.id && !i.error).map((i) => i.id!),
    busy: items.some((i) => !i.id && !i.error),
    full: items.length >= WALL_ATTACHMENTS_MAX,
  }
}

export type AttachmentUploads = ReturnType<typeof useAttachmentUploads>

/** Botão "Anexar" + lista do que está sendo enviado. */
export function AttachmentPicker({ uploads, idSuffix }: { uploads: AttachmentUploads; idSuffix: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        id={`attach-${idSuffix}`}
        type="file"
        multiple
        accept={UPLOAD_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) void uploads.add(e.target.files)
          e.target.value = ''
        }}
      />
      <button type="button" className="btn-ghost min-h-10 text-sm" disabled={uploads.full} onClick={() => input.current?.click()} title={`Até ${WALL_ATTACHMENTS_MAX} arquivos de 10 MB`}>
        <Paperclip size={16} aria-hidden /> Anexar
      </button>
    </>
  )
}

export function PendingAttachments({ uploads }: { uploads: AttachmentUploads }) {
  if (!uploads.items.length) return null
  return (
    <ul className="mt-2 space-y-1.5" aria-label="Anexos">
      {uploads.items.map((i) => (
        <li key={i.key} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-sm">
          {i.error ? (
            <X size={16} className="shrink-0 text-danger" aria-hidden />
          ) : i.id ? (
            <Paperclip size={16} className="shrink-0 text-ink-muted" aria-hidden />
          ) : (
            <Loader2 size={16} className="shrink-0 animate-spin text-ink-muted" aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate">{i.name}</span>
            <span className={`block text-xs ${i.error ? 'text-danger' : 'text-ink-muted'}`}>
              {i.error ?? (i.id ? formatBytes(i.size) : `Enviando… ${i.progress}%`)}
            </span>
          </span>
          <button type="button" className="btn-ghost min-h-9 px-2" onClick={() => uploads.remove(i.key)} aria-label={`Tirar ${i.name}`}>
            <X size={16} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}

function fileIcon(a: WallAttachmentItem) {
  if (a.image) return <FileImage size={18} aria-hidden />
  if (/sheet|excel/.test(a.mimeType)) return <FileSpreadsheet size={18} aria-hidden />
  if (/presentation|powerpoint/.test(a.mimeType)) return <Presentation size={18} aria-hidden />
  return <FileText size={18} aria-hidden />
}

/** Anexos de uma postagem: imagens em miniatura (abrem em nova aba) e arquivos como linhas para baixar. */
export function AttachmentList({ items }: { items: WallAttachmentItem[] }) {
  if (!items.length) return null
  const images = items.filter((a) => a.image)
  const files = items.filter((a) => !a.image)
  return (
    <div className="mt-2 space-y-2">
      {images.length > 0 && (
        <div className={`grid gap-1.5 ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {images.map((a) => (
            <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-line bg-parchment">
              <img src={a.url} alt={a.name} loading="lazy" className={`w-full object-cover ${images.length === 1 ? 'max-h-96' : 'aspect-square'}`} />
            </a>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((a) => (
            <li key={a.id}>
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-brand">
                <span className="text-brand">{fileIcon(a)}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-brand">{a.name}</span>
                <span className="shrink-0 text-xs text-ink-muted">{formatBytes(a.sizeBytes)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
