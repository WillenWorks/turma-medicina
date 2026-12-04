import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, FileText, Folder, Link2, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { MaterialResponse } from '@turma/shared'
import { api } from '../lib/api'
import { Dialog, FormError } from './Dialog'

const ICONS = { drive_file: FileText, drive_folder: Folder, link: Link2 }
const LABELS = { drive_file: 'Drive', drive_folder: 'Pasta do Drive', link: 'Link' }

export function MaterialList({ materials, canManage }: { materials: MaterialResponse[]; canManage: boolean }) {
  const qc = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: string) => api.post('/materials/delete', undefined, { id }),
    onSettled: () => qc.invalidateQueries(),
  })
  if (materials.length === 0) return null
  return (
    <ul className="space-y-1.5">
      {materials.map((m) => {
        const Icon = ICONS[m.kind]
        return (
          <li key={m.id} className="flex items-center gap-2">
            <a
              href={m.url}
              target="_blank"
              rel="noreferrer noopener"
              className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-semibold text-emerald-800 hover:border-teal-500"
            >
              <Icon size={16} className="shrink-0 text-gold-700" aria-hidden />
              <span className="truncate">{m.title}</span>
              <span className="ml-auto shrink-0 text-xs font-normal text-ink-muted">{LABELS[m.kind]}</span>
              <ExternalLink size={14} className="shrink-0 text-ink-muted" aria-hidden />
            </a>
            {canManage && (
              <button type="button" onClick={() => remove.mutate(m.id)} className="btn-ghost min-h-10 px-2 text-danger" aria-label={`Remover ${m.title}`}>
                <Trash2 size={16} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Botão + diálogo para anexar link (Drive ou qualquer site). `target` diz onde o material fica preso. */
export function AddMaterialButton({ target, label = 'Material' }: { target: Record<string, string | null | undefined>; label?: string }) {
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post('/materials/create', { ...target, ...body }),
    onSuccess: async () => {
      await qc.invalidateQueries()
      setOpen(false)
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    save.mutate({ title: f.get('title'), url: String(f.get('url')).trim() })
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost border border-line text-sm">
        <Plus size={16} aria-hidden /> {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Anexar material">
        <form onSubmit={submit} className="grid gap-3">
          <div>
            <label className="label" htmlFor="mat-url">Link</label>
            <input id="mat-url" name="url" type="url" required className="field" placeholder="https://drive.google.com/…" />
            <p className="mt-1 text-xs text-ink-muted">No Drive: Compartilhar → “Qualquer pessoa da Unifacvest com o link” → Copiar link.</p>
          </div>
          <div>
            <label className="label" htmlFor="mat-title">Título</label>
            <input id="mat-title" name="title" required maxLength={200} className="field" placeholder="Ex.: Slides — membro superior" />
          </div>
          <FormError error={save.error} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost">Cancelar</button>
            <button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Salvando…' : 'Anexar'}</button>
          </div>
        </form>
      </Dialog>
    </>
  )
}
