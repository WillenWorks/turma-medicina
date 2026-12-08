import type { ReactNode } from 'react'

/** Controle segmentado acessível (grupo de rádios com cara de botões). */
export function Segmented<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  render,
  hideLegend = false,
}: {
  name: string
  legend: string
  options: readonly T[]
  value: T
  onChange: (v: T) => void
  render: (v: T) => ReactNode
  /** Esconde a legenda (quando o contexto já diz o que é), mantendo-a para leitores de tela. */
  hideLegend?: boolean
}) {
  return (
    <fieldset>
      <legend className={hideLegend ? 'sr-only' : 'label'}>{legend}</legend>
      <div className="grid gap-1 rounded-lg bg-parchment p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label
            key={o}
            className={`btn min-h-11 cursor-pointer px-2 text-sm has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-gold-500 ${value === o ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}
          >
            <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} className="sr-only" />
            {render(o)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
