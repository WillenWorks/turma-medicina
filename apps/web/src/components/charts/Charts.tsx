import { useState, type ReactNode } from 'react'
import { useWidth } from './useWidth'

/**
 * Gráficos do painel da plataforma (spec 0030), em SVG à mão (sem biblioteca): marcas finas, grade discreta,
 * dica ao passar o mouse/dedo e, em cada cartão, a opção de ver os números em tabela.
 */

export const pct = (v: number, digits = 0) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`
export const num = (v: number) => v.toLocaleString('pt-BR')

const AXIS = 'var(--color-ink-muted)'
const GRID = 'var(--viz-grid)'
const FONT = 12

// ---------- Cartão com alternância gráfico/tabela ----------

export function ChartCard({
  title,
  subtitle,
  legend,
  table,
  children,
}: {
  title: string
  subtitle?: ReactNode
  legend?: ReactNode
  table: ReactNode
  children: ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className="card min-w-0 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg">{title}</h2>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        <button type="button" className="btn-ghost min-h-9 text-sm" onClick={() => setAsTable(!asTable)} aria-pressed={asTable}>
          {asTable ? 'Ver gráfico' : 'Ver tabela'}
        </button>
      </div>
      {legend && !asTable && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink">{legend}</div>}
      <div className="mt-3">{asTable ? <div className="overflow-x-auto">{table}</div> : children}</div>
    </section>
  )
}

export function LegendItem({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {dashed ? (
        <svg width="18" height="4" aria-hidden>
          <line x1="0" y1="2" x2="18" y2="2" stroke={color} strokeWidth="2" strokeDasharray="4 3" />
        </svg>
      ) : (
        <span className="inline-block size-2.5 rounded-sm" style={{ background: color }} aria-hidden />
      )}
      {label}
    </span>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full min-w-max text-sm">
      <thead>
        <tr className="border-b border-line text-left text-ink-muted">
          {head.map((h) => (
            <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-line/60">
            {r.map((c, j) => (
              <td key={j} className={`px-2 py-1.5 ${j > 0 ? 'tabular-nums' : ''}`}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x + 12, 0), width - 200)
  return (
    <div
      className="pointer-events-none absolute z-10 w-[190px] rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink shadow-card"
      style={{ left, top: Math.max(0, y - 10) }}
      role="status"
    >
      {children}
    </div>
  )
}

const niceMax = (v: number) => {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
}

// ---------- Linha com previsão (proporção 0–1) ----------

export interface TrendPoint {
  label: string
  value: number
  partial?: boolean
  detail?: string
}
export interface ForecastPoint {
  label: string
  value: number
  lo: number
  hi: number
}

export function TrendChart({ points, forecast, target, height = 260 }: { points: TrendPoint[]; forecast: ForecastPoint[]; target?: number; height?: number }) {
  const { ref, width } = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { top: 12, right: 16, bottom: 28, left: 40 }
  const all = [...points.map((p) => ({ ...p, kind: 'real' as const })), ...forecast.map((f) => ({ ...f, kind: 'prev' as const }))]
  const n = all.length
  const iw = width - m.left - m.right
  const ih = height - m.top - m.bottom
  const x = (i: number) => m.left + (n <= 1 ? iw / 2 : (i * iw) / (n - 1))
  const y = (v: number) => m.top + ih - v * ih
  const real = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join('')
  const lastIdx = points.length - 1
  const prevLine = forecast.length ? `M${x(lastIdx)},${y(points[lastIdx]?.value ?? 0)}` + forecast.map((f, i) => `L${x(lastIdx + 1 + i)},${y(f.value)}`).join('') : ''
  const band = forecast.length
    ? `M${x(lastIdx)},${y(points[lastIdx]?.value ?? 0)}` +
      forecast.map((f, i) => `L${x(lastIdx + 1 + i)},${y(f.hi)}`).join('') +
      [...forecast].reverse().map((f, i) => `L${x(lastIdx + forecast.length - i)},${y(f.lo)}`).join('') +
      'Z'
    : ''
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))))

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const px = e.clientX - rect.left
    const i = Math.round(((px - m.left) / iw) * (n - 1))
    setHover(Math.min(n - 1, Math.max(0, i)))
  }
  const h = hover !== null ? all[hover] : null

  return (
    <div ref={ref} className="relative min-w-0">
      <svg width={width} height={height} role="img" aria-label="Linha semanal com previsão" className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={m.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={FONT} fill={AXIS}>{pct(t)}</text>
          </g>
        ))}
        {all.map((p, i) =>
          i % step === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={FONT} fill={AXIS}>{p.label}</text>
          ) : null,
        )}
        {target !== undefined && (
          <g>
            <line x1={m.left} x2={width - m.right} y1={y(target)} y2={y(target)} stroke="var(--color-gold-700)" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={width - m.right} y={y(target) - 5} textAnchor="end" fontSize={FONT} fill="var(--color-gold-700)">Meta {pct(target)}</text>
          </g>
        )}
        {band && <path d={band} fill="var(--color-brand)" opacity={0.14} />}
        {prevLine && <path d={prevLine} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeDasharray="5 4" />}
        <path d={real} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={p.partial ? 4 : 4} fill={p.partial ? 'var(--color-surface)' : 'var(--color-brand)'} stroke="var(--color-brand)" strokeWidth={2} />
        ))}
        {h && hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + ih} stroke={AXIS} strokeWidth={1} opacity={0.6} />
        )}
        <rect
          x={m.left}
          y={m.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {h && hover !== null && (
        <Tooltip x={x(hover)} y={y(h.value)} width={width}>
          <p className="font-semibold">{h.label}{h.kind === 'prev' ? ' (previsão)' : 'partial' in h && h.partial ? ' (semana em curso)' : ''}</p>
          <p>{pct(h.value, 1)}</p>
          {h.kind === 'prev' && 'lo' in h && <p className="text-ink-muted">IC 95%: {pct(h.lo)} a {pct(h.hi)}</p>}
          {'detail' in h && h.detail && <p className="text-ink-muted">{h.detail}</p>}
        </Tooltip>
      )}
    </div>
  )
}

// ---------- Barras (uma série ou empilhadas) ----------

export interface BarSeries {
  key: string
  label: string
  color: string
}

export function BarChart({
  labels,
  series,
  values,
  height = 240,
  format = num,
}: {
  labels: string[]
  series: BarSeries[]
  /** values[i][s] = valor da série s na barra i. */
  values: number[][]
  height?: number
  format?: (v: number) => string
}) {
  const { ref, width } = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { top: 10, right: 8, bottom: 28, left: 40 }
  const iw = width - m.left - m.right
  const ih = height - m.top - m.bottom
  const totals = values.map((v) => v.reduce((a, b) => a + b, 0))
  const max = niceMax(Math.max(1, ...totals))
  const band = iw / Math.max(1, labels.length)
  const bw = Math.max(4, Math.min(36, band * 0.62))
  const y = (v: number) => m.top + ih - (v / max) * ih
  const ticks = [0, max / 2, max]
  const step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(iw / 60))))

  return (
    <div ref={ref} className="relative min-w-0">
      <svg width={width} height={height} role="img" aria-label="Gráfico de barras" className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={m.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={FONT} fill={AXIS}>{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const cx = m.left + band * i + band / 2
          let acc = 0
          const segs = series.map((s, si) => {
            const v = values[i]?.[si] ?? 0
            const y0 = y(acc)
            acc += v
            const y1 = y(acc)
            return { s, v, y0, y1 }
          }).filter((g) => g.v > 0)
          return (
            <g key={l}>
              {segs.map((g, gi) => {
                const top = gi === segs.length - 1
                const hgt = Math.max(0, g.y0 - g.y1)
                // Ponta arredondada só no topo da pilha; 2px de respiro entre segmentos.
                return top ? (
                  <path
                    key={g.s.key}
                    d={roundedTop(cx - bw / 2, g.y1, bw, hgt, Math.min(4, hgt, bw / 2))}
                    fill={g.s.color}
                    stroke="var(--color-surface)"
                    strokeWidth={gi > 0 ? 2 : 0}
                    paintOrder="stroke"
                  />
                ) : (
                  <rect key={g.s.key} x={cx - bw / 2} y={g.y1} width={bw} height={hgt} fill={g.s.color} stroke="var(--color-surface)" strokeWidth={gi > 0 ? 2 : 0} paintOrder="stroke" />
                )
              })}
              {(i % step === 0 || i === labels.length - 1) && (
                <text x={cx} y={height - 8} textAnchor="middle" fontSize={FONT} fill={AXIS}>{l}</text>
              )}
              <rect
                x={m.left + band * i}
                y={m.top}
                width={band}
                height={ih}
                fill={hover === i ? 'var(--color-ink)' : 'transparent'}
                opacity={hover === i ? 0.05 : 1}
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              />
            </g>
          )
        })}
      </svg>
      {hover !== null && (
        <Tooltip x={m.left + band * hover + band / 2} y={y(totals[hover] ?? 0)} width={width}>
          <p className="font-semibold">{labels[hover]}</p>
          {series.length > 1 && <p>Total: {format(totals[hover] ?? 0)}</p>}
          {series.map((s, si) => (
            <p key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-sm" style={{ background: s.color }} aria-hidden />
              {s.label}: {format(values[hover]?.[si] ?? 0)}
            </p>
          ))}
        </Tooltip>
      )}
    </div>
  )
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return ''
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

// ---------- Funil (barras horizontais) ----------

export function Funnel({ steps }: { steps: { label: string; value: number; hint?: string }[] }) {
  const base = Math.max(1, steps[0]?.value ?? 1)
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const share = s.value / base
        const prev = i > 0 ? steps[i - 1]!.value : null
        return (
          <li key={s.label}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">{s.label}</span>
              <span className="tabular-nums text-ink">
                {num(s.value)} <span className="text-ink-muted">· {pct(share)}{prev ? ` · ${pct(prev > 0 ? s.value / prev : 0)} da etapa anterior` : ''}</span>
              </span>
            </div>
            <div className="mt-1 h-3 rounded-r bg-parchment" aria-hidden>
              <div className="h-3 rounded-r" style={{ width: `${Math.max(share > 0 ? 1 : 0, share * 100)}%`, background: 'var(--color-brand)' }} />
            </div>
            {s.hint && <p className="mt-0.5 text-xs text-ink-muted">{s.hint}</p>}
          </li>
        )
      })}
    </ol>
  )
}

// ---------- Mapa de calor (retenção) ----------

export function Heatmap({ rows, columns }: { rows: { label: string; size: number; values: (number | null)[] }[]; columns: string[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate text-sm" style={{ borderSpacing: 2 }}>
        <thead>
          <tr className="text-left text-ink-muted">
            <th className="px-2 py-1 font-semibold">Semana de entrada</th>
            <th className="px-2 py-1 text-right font-semibold">Pessoas</th>
            {columns.map((c) => (
              <th key={c} className="px-2 py-1 text-center font-semibold">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="px-2 py-1 whitespace-nowrap">{r.label}</td>
              <td className="px-2 py-1 text-right tabular-nums">{num(r.size)}</td>
              {r.values.map((v, i) => (
                <td
                  key={i}
                  title={v === null ? 'Ainda sem dado' : `${columns[i]}: ${pct(v)} de ${r.size}`}
                  className="h-9 min-w-16 rounded px-2 text-center tabular-nums"
                  style={
                    v === null
                      ? { background: 'transparent', color: 'var(--color-ink-muted)' }
                      : {
                          // Uma cor só, do claro (pouco) ao escuro (muito).
                          background: `color-mix(in oklab, var(--color-brand) ${Math.round(12 + v * 78)}%, var(--color-surface))`,
                          color: v > 0.55 ? 'var(--color-surface)' : 'var(--color-ink)',
                        }
                  }
                >
                  {v === null ? '·' : pct(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------- Minigráfico ----------

export function Sparkline({ values, width = 96, height = 28 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <span className="text-ink-muted">–</span>
  const x = (i: number) => 2 + (i * (width - 4)) / (values.length - 1)
  const y = (v: number) => height - 3 - Math.min(1, Math.max(0, v)) * (height - 6)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')
  return (
    <svg width={width} height={height} aria-hidden className="inline-block align-middle">
      <path d={d} fill="none" stroke="var(--color-brand)" strokeWidth={1.75} strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1]!)} r={2.5} fill="var(--color-brand)" />
    </svg>
  )
}
