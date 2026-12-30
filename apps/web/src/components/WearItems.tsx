import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Shirt } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { WEAR_ITEM_LABELS, WEAR_ITEMS, wearItemsText, type WearItem } from '@turma/shared'
import { Dialog, FormError } from './Dialog'

/** Etiqueta com o que vestir/levar; não aparece quando não há nada informado. */
export function WearItemsBadge({ items, small = false }: { items: WearItem[] | null | undefined; small?: boolean }) {
  const text = wearItemsText(items)
  if (!text) return null
  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded bg-gold-100 font-semibold text-gold-700 ${small ? 'px-1.5 py-0.5 text-[11px] leading-tight' : 'px-2 py-0.5 text-sm'}`}>
      <Shirt size={small ? 12 : 16} className="shrink-0" aria-hidden />
      <span className="sr-only">Vestir ou levar: </span>
      {text}
    </span>
  )
}

export function WearItemsFieldset({ value, onChange }: { value: WearItem[]; onChange: (items: WearItem[]) => void }) {
  return (
    <fieldset className="rounded-lg border border-line px-3 py-1">
      <legend className="px-1 text-xs font-bold tracking-wide text-ink-muted uppercase">Vestir ou levar</legend>
      <div className="flex flex-wrap gap-x-5">
        {WEAR_ITEMS.map((item) => (
          <label key={item} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={value.includes(item)}
              onChange={(e) => onChange(e.target.checked ? [...value, item] : value.filter((i) => i !== item))}
              className="size-5 accent-emerald-700"
            />
            {WEAR_ITEM_LABELS[item]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export type WearScope = 'session' | 'slot'

/** `dayLabel` presente = aberto a partir de uma aula: pergunta se vale só nesse dia ou em todas as semanas. */
export function WearItemsDialog({
  initial,
  dayLabel,
  intro,
  save,
  onClose,
}: {
  initial: WearItem[] | null
  dayLabel?: string
  intro: ReactNode
  save: (items: WearItem[], scope: WearScope) => Promise<unknown>
  onClose: () => void
}) {
  const qc = useQueryClient()
  const [items, setItems] = useState<WearItem[]>(initial ?? [])
  const [scope, setScope] = useState<WearScope>(dayLabel ? 'session' : 'slot')
  const mutation = useMutation({
    mutationFn: () => save(items, scope),
    onSuccess: async () => {
      await Promise.all(['agenda', 'session', 'schedule-slots'].map((key) => qc.invalidateQueries({ queryKey: [key] })))
      onClose()
    },
  })

  return (
    <Dialog open onClose={onClose} title="Roupa branca, touca e máscara">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          mutation.mutate()
        }}
        className="grid gap-3"
      >
        <p className="-mt-2 text-sm text-ink-muted">{intro}</p>
        <WearItemsFieldset value={items} onChange={setItems} />
        {dayLabel && (
          <fieldset className="rounded-lg border border-line px-3 py-1">
            <legend className="px-1 text-xs font-bold tracking-wide text-ink-muted uppercase">Vale para</legend>
            {(
              [
                ['session', `Só ${dayLabel}`],
                ['slot', 'Todas as semanas desta aula, inclusive as que já passaram'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="radio" name="wear-scope" checked={scope === value} onChange={() => setScope(value)} className="size-5 shrink-0 accent-emerald-700" />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <p className="text-xs text-ink-muted">
          {scope === 'slot' && 'Dias que você já ajustou separadamente continuam como estão. '}
          Se não precisar de nada, deixe tudo desmarcado. A turma não recebe aviso.
        </p>
        <FormError error={mutation.error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={mutation.isPending} className="btn-primary">{mutation.isPending ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialog>
  )
}
