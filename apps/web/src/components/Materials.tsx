import { useAuthOptions } from '../lib/cohort'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, FileImage, FileSpreadsheet, FileText, Folder, Link2, Paperclip, Pencil, Plus, Presentation, Trash2, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  checkUpload,
  formatBytes,
  MATERIAL_CATEGORIES,
  MATERIAL_CATEGORY_LABELS,
  MATERIAL_CATEGORY_ORDER,
  UPLOAD_ACCEPT,
  type MaterialCategory,
  type MaterialResponse,
} from '@turma/shared'
import { api, apiUrl } from '../lib/api'
import { useUndoableDelete } from '../lib/useUndoableDelete'
import { ChangeHistory } from './ChangeHistory'
import { Dialog, FormError } from './Dialog'

const LINK_LABELS = { drive_file: 'Drive', drive_folder: 'Pasta do Drive', link: 'Link' } as const

function fileKindLabel(m: MaterialResponse): string {
  const ext = /\.([a-z0-9]+)$/i.exec(m.fileName ?? '')?.[1]?.toUpperCase() ?? 'Arquivo'
  return m.sizeBytes ? `${ext} · ${formatBytes(m.sizeBytes)}` : ext
}

function MaterialIcon({ m }: { m: MaterialResponse }) {
  const cls = 'shrink-0 text-gold-700'
  if (m.kind === 'drive_folder') return <Folder size={16} className={cls} aria-hidden />
  if (m.kind === 'link') return <Link2 size={16} className={cls} aria-hidden />
  if (m.kind === 'file') {
    const mime = m.mimeType ?? ''
    if (mime.startsWith('image/')) return <FileImage size={16} className={cls} aria-hidden />
    if (mime.includes('sheet') || mime.includes('excel')) return <FileSpreadsheet size={16} className={cls} aria-hidden />
    if (mime.includes('presentation') || mime.includes('powerpoint')) return <Presentation size={16} className={cls} aria-hidden />
  }
  return <FileText size={16} className={cls} aria-hidden />
}

const hrefOf = (m: MaterialResponse) => (m.kind === 'file' ? apiUrl(`materials/open?id=${m.id}`).toString() : (m.url ?? '#'))

function MaterialItem({ m, canManage, onEdit }: { m: MaterialResponse; canManage: boolean; onEdit: () => void }) {
  const remove = useUndoableDelete('materials')
  return (
    <li className="flex items-center gap-1">
      <a
        href={hrefOf(m)}
        target="_blank"
        rel="noreferrer noopener"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-brand hover:border-teal-500"
      >
        <MaterialIcon m={m} />
        <span className="truncate">{m.title}</span>
        <span className="ml-auto shrink-0 text-xs font-normal text-ink-muted">{m.kind === 'file' ? fileKindLabel(m) : LINK_LABELS[m.kind]}</span>
        <ExternalLink size={14} className="shrink-0 text-ink-muted" aria-hidden />
      </a>
      {canManage && (
        <>
          <button type="button" onClick={onEdit} className="btn-ghost min-h-11 px-2" aria-label={`Editar ${m.title}`}>
            <Pencil size={16} />
          </button>
          <button
            type="button"
            onClick={() => window.confirm(`Remover "${m.title}"?`) && remove.mutate({ id: m.id, label: `Material removido: ${m.title}` })}
            disabled={remove.isPending}
            className="btn-ghost min-h-11 px-2 text-danger"
            aria-label={`Remover ${m.title}`}
          >
            <Trash2 size={16} />
          </button>
        </>
      )}
    </li>
  )
}

/** Lista de materiais; `grouped` separa por categoria (página da disciplina), com as pastas do Drive primeiro. */
export function MaterialList({ materials, canManage, grouped = false }: { materials: MaterialResponse[]; canManage: boolean; grouped?: boolean }) {
  const [editing, setEditing] = useState<MaterialResponse | null>(null)
  if (materials.length === 0) return null

  const item = (m: MaterialResponse) => <MaterialItem key={m.id} m={m} canManage={canManage} onEdit={() => setEditing(m)} />
  return (
    <>
      {grouped ? (
        <div className="space-y-4">
          {MATERIAL_CATEGORY_ORDER.map((cat) => {
            const items = materials.filter((m) => m.category === cat)
            if (items.length === 0) return null
            return (
              <section key={cat} aria-labelledby={`mat-cat-${cat}`}>
                <h3 id={`mat-cat-${cat}`} className="mb-1.5 font-sans text-xs font-bold tracking-wide text-ink-muted uppercase">
                  {MATERIAL_CATEGORY_LABELS[cat]} <span className="font-normal">({items.length})</span>
                </h3>
                <ul className="space-y-1.5">{items.map(item)}</ul>
              </section>
            )
          })}
        </div>
      ) : (
        <ul className="space-y-1.5">{materials.map(item)}</ul>
      )}
      {editing && <MaterialFormDialog material={editing} target={{}} onClose={() => setEditing(null)} />}
    </>
  )
}

type Target = Record<string, string | null | undefined>

/** Envia o arquivo direto ao Storage (link assinado), com progresso. */
function uploadFile(url: string, headers: Record<string, string>, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('O envio do arquivo falhou. Tente de novo.')))
    xhr.onerror = () => reject(new Error('Sem conexão durante o envio. Tente de novo.'))
    xhr.send(file)
  })
}

function MaterialFormDialog({ target, material, defaultCategory = 'outros', onClose }: { target: Target; material?: MaterialResponse; defaultCategory?: MaterialCategory; onClose: () => void }) {
  const { cohort } = useAuthOptions()
  const qc = useQueryClient()
  const editing = Boolean(material)
  const [mode, setMode] = useState<'link' | 'file'>('link')
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState(material?.title ?? '')
  const [titleTyped, setTitleTyped] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const fileProblem = file ? checkUpload(file) : null

  const save = useMutation({
    mutationFn: async (form: { title: string; category: MaterialCategory; url: string | null }) => {
      if (material) {
        return api.post('/materials/update', { title: form.title, category: form.category, url: material.kind === 'file' ? null : form.url }, { id: material.id })
      }
      if (mode === 'link') {
        return api.post('/materials/create', { ...target, title: form.title, category: form.category, url: form.url })
      }
      if (!file) throw new Error('Escolha um arquivo.')
      const target2 = await api.post<{ url: string; storagePath: string; mimeType: string }>('/materials/upload-url', {
        fileName: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
        disciplineId: target.disciplineId ?? null,
      })
      setProgress(0)
      await uploadFile(target2.url, { 'Content-Type': target2.mimeType }, file, setProgress)
      return api.post('/materials/create', {
        ...target,
        title: form.title,
        category: form.category,
        storagePath: target2.storagePath,
        fileName: file.name,
        sizeBytes: file.size,
        mimeType: target2.mimeType,
      })
    },
    onSuccess: async () => {
      await qc.invalidateQueries()
      onClose()
    },
    onSettled: () => setProgress(null),
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const url = String(f.get('url') ?? '').trim()
    save.mutate({ title: title.trim(), category: f.get('category') as MaterialCategory, url: url || null })
  }

  function chooseFile(next: File | null) {
    setFile(next)
    // Sugere o título pelo nome do arquivo enquanto a pessoa não tiver digitado um título próprio.
    if (next && !titleTyped) setTitle(next.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
  }

  const showLink = editing ? material?.kind !== 'file' : mode === 'link'

  return (
    <Dialog open onClose={onClose} title={editing ? 'Editar material' : 'Adicionar material'}>
      <form onSubmit={submit} className="grid gap-3">
        {!editing && (
          <fieldset className="grid grid-cols-2 gap-1 rounded-lg bg-parchment p-1">
            <legend className="sr-only">Tipo de material</legend>
            {(['link', 'file'] as const).map((m) => (
              <label key={m} className={`btn cursor-pointer text-sm ${mode === m ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}>
                <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                {m === 'link' ? (
                  <>
                    <Link2 size={16} aria-hidden /> Link (Drive)
                  </>
                ) : (
                  <>
                    <Paperclip size={16} aria-hidden /> Arquivo
                  </>
                )}
              </label>
            ))}
          </fieldset>
        )}

        {showLink ? (
          <div>
            <label className="label" htmlFor="mat-url">Link</label>
            <input id="mat-url" name="url" type="url" required defaultValue={material?.url ?? ''} className="field" placeholder="https://drive.google.com/…" />
            <p className="mt-1 text-xs text-ink-muted">
              Livros e arquivos grandes: no Drive, Compartilhar → “Qualquer pessoa da {cohort.isDefault === false ? 'instituição' : 'Unifacvest'} com o link” → Copiar link.
            </p>
          </div>
        ) : editing ? (
          <p className="flex items-center gap-2 rounded-lg bg-parchment/60 px-3 py-2 text-sm">
            <Paperclip size={16} className="text-ink-muted" aria-hidden /> {material?.fileName} {material?.sizeBytes ? `· ${formatBytes(material.sizeBytes)}` : ''}
          </p>
        ) : (
          <div>
            <label className="label" htmlFor="mat-file">Arquivo (até 10 MB)</label>
            <input
              id="mat-file"
              type="file"
              required
              accept={UPLOAD_ACCEPT}
              onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
              className="field py-2 file:mr-3 file:rounded-md file:border-0 file:bg-teal-100 file:px-3 file:py-1 file:font-semibold file:text-brand"
            />
            <p className="mt-1 text-xs text-ink-muted">PDF, Word, PowerPoint, Excel, texto ou imagem. Livros (≈ 20 MB) vão pelo Drive.</p>
            {file && !fileProblem && <p className="mt-1 text-sm text-ink-muted">{formatBytes(file.size)}</p>}
            {fileProblem && (
              <p role="alert" className="mt-1 text-sm font-semibold text-danger">
                {fileProblem}{' '}
                {/Drive/.test(fileProblem) && (
                  <button type="button" className="underline" onClick={() => setMode('link')}>Colar link</button>
                )}
              </p>
            )}
          </div>
        )}

        <div>
          <label className="label" htmlFor="mat-title">Título</label>
          <input id="mat-title" name="title" required maxLength={200} value={title} onChange={(e) => (setTitle(e.target.value), setTitleTyped(e.target.value.trim() !== ''))} className="field" placeholder="Ex.: Lista 1 — membro superior" />
        </div>
        <div>
          <label className="label" htmlFor="mat-cat">Categoria</label>
          <select id="mat-cat" name="category" className="field" defaultValue={material?.category ?? defaultCategory}>
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{MATERIAL_CATEGORY_LABELS[c]}</option>
            ))}
          </select>
        </div>

        {progress !== null && (
          <div aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-parchment" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Envio do arquivo">
              <div className="h-full bg-teal-500 transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1 text-xs text-ink-muted">Enviando… {progress}%</p>
          </div>
        )}
        <FormError error={save.error} />
        {material && <ChangeHistory type="material" id={material.id} />}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={save.isPending || Boolean(fileProblem && mode === 'file')} className="btn-primary">
            {save.isPending ? 'Salvando…' : editing ? 'Salvar' : mode === 'file' ? (
              <>
                <Upload size={16} aria-hidden /> Enviar
              </>
            ) : (
              'Adicionar'
            )}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** Botão + diálogo para anexar link (Drive ou qualquer site) ou arquivo pequeno. `target` diz onde o material fica preso. */
export function AddMaterialButton({ target, label = 'Material', defaultCategory }: { target: Target; label?: string; defaultCategory?: MaterialCategory }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost border border-line text-sm">
        <Plus size={16} aria-hidden /> {label}
      </button>
      {open && <MaterialFormDialog target={target} defaultCategory={defaultCategory} onClose={() => setOpen(false)} />}
    </>
  )
}
