import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, CircleSlash, OctagonAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { BarChart, ChartCard, DataTable, Funnel, Heatmap, LegendItem, Sparkline, TrendChart, num, pct } from '../components/charts/Charts'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { usePlatformAdmin } from './PlatformRequestsPage'

/** Painel da plataforma (spec 0030): adoção, uso e tendência de cada turma, com modelos estatísticos simples. */

type Engagement = 'login' | 'tarefa' | 'revisao' | 'agenda' | 'comentario' | 'mural'
type Health = 'saudavel' | 'atencao' | 'risco' | 'sem_dados'

interface Metrics {
  students: number
  linked: number
  pendingAccess: number
  activation: { rate: number; ci: [number, number] }
  weeks: { start: string; partial: boolean; wau: number; rate: number; engagement: Record<Engagement, number> }[]
  dau: { day: string; users: number }[]
  mau: number
  stickiness: number
  funnel: { lista: number; contas: number; ativos28: number; ativos7: number; habituais: number }
  lastWeek: { wau: number; rate: number; ci: [number, number] }
  trend: { n: number; slope: number; intercept: number; r2: number; slopeCi: [number, number] | null }
  forecast: { values: number[]; lower: number[]; upper: number[]; residualSd: number; weeks: string[] }
  pilot: { target: number; weeksNeeded: number; weeksInRow: number }
  retention: { cohortWeek: string; size: number; rates: (number | null)[] }[]
  health: Health
  published: Record<string, number>
}

interface CohortRow {
  id: string
  slug: string
  name: string
  organization: string | null
  status: string
  isDefault: boolean
  createdAt: string | null
  metrics: Metrics
}

interface Dashboard {
  generatedAt: string
  today: string
  pendingCohortRequests: number
  platform: Metrics
  cohorts: CohortRow[]
}

const ENGAGEMENT: { key: Engagement; label: string; color: string }[] = [
  { key: 'login', label: 'Entrou no site', color: 'var(--viz-1)' },
  { key: 'tarefa', label: 'Tarefas concluídas', color: 'var(--viz-2)' },
  { key: 'revisao', label: 'Revisões', color: 'var(--viz-3)' },
  { key: 'agenda', label: 'Agenda pessoal', color: 'var(--viz-4)' },
  { key: 'comentario', label: 'Comentários', color: 'var(--viz-5)' },
  { key: 'mural', label: 'Mural', color: 'var(--viz-6)' },
]

const PUBLISHED: { key: string; label: string }[] = [
  { key: 'provasEventos', label: 'Provas e eventos' },
  { key: 'tarefas', label: 'Tarefas' },
  { key: 'materiais', label: 'Materiais' },
  { key: 'avisos', label: 'Avisos' },
  { key: 'diario', label: 'Diário de aula' },
]

const HEALTH: Record<Health, { label: string; color: string; icon: ReactNode; hint: string }> = {
  saudavel: { label: 'Saudável', color: 'var(--status-good)', icon: <CheckCircle2 size={16} aria-hidden />, hint: 'Na meta e sem queda significativa.' },
  atencao: { label: 'Atenção', color: 'var(--status-warning)', icon: <AlertTriangle size={16} aria-hidden />, hint: 'Abaixo da meta, mas sem queda significativa.' },
  risco: { label: 'Em risco', color: 'var(--color-danger)', icon: <OctagonAlert size={16} aria-hidden />, hint: 'Abaixo de 40% ou em queda estatisticamente significativa.' },
  sem_dados: { label: 'Sem dados', color: 'var(--color-ink-muted)', icon: <CircleSlash size={16} aria-hidden />, hint: 'A turma ainda não tem alunos na lista.' },
}

const STATUS: Record<string, string> = { pilot: 'Piloto', active: 'Ativa', suspended: 'Suspensa', archived: 'Arquivada' }

/** "2026-12-08" → "08/12". */
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const pp = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} p.p.`
const ci = (c: [number, number]) => `IC 95%: ${pct(c[0])} a ${pct(c[1])}`

function trendText(t: Metrics['trend']) {
  if (t.n < 3 || !t.slopeCi) return { short: 'Poucos dados', long: 'São precisas ao menos 3 semanas completas para estimar a tendência.' }
  const sig = t.slopeCi[0] > 0 || t.slopeCi[1] < 0
  return {
    short: `${pp(t.slope)}/sem.`,
    long: `${sig ? (t.slope > 0 ? 'Alta significativa' : 'Queda significativa') : 'Sem tendência significativa'} · IC 95%: ${pp(t.slopeCi[0])} a ${pp(t.slopeCi[1])} · R² ${t.r2.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} · ${t.n} semanas`,
  }
}

export function PlatformDashboardPage() {
  const isAdmin = usePlatformAdmin()
  const q = useQuery({ queryKey: ['platform-dashboard'], queryFn: () => api.get<Dashboard>('/platform/dashboard'), enabled: isAdmin, staleTime: 60_000 })
  const [scope, setScope] = useState('all')

  if (!isAdmin) return <p className="card p-4">Só o responsável pela plataforma vê este painel.</p>
  if (q.isLoading) return <Skeleton lines={6} />
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />

  const d = q.data
  const cohort = d.cohorts.find((c) => c.id === scope) ?? null
  const m = cohort ? cohort.metrics : d.platform

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl md:text-4xl">Painel da plataforma</h1>
        <p className="mt-1 text-ink-muted">
          Adoção e uso dos alunos nas últimas 12 semanas. Dados de {dmy(d.today)}, gerados às{' '}
          {new Date(d.generatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Só números agregados; nenhum aluno é identificado.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block font-semibold">Ver</span>
          <select className="field mt-1 min-w-64" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">Plataforma (todas as turmas)</option>
            {d.cohorts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-ghost min-h-10 text-sm" onClick={() => void q.refetch()} disabled={q.isFetching}>
          {q.isFetching ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>

      <Kpis m={m} cohort={cohort} d={d} />
      <Charts key={scope} m={m} />
      {!cohort && <CohortTable rows={d.cohorts} onPick={setScope} />}
      <Published m={m} />
      <Methodology />
    </div>
  )
}

function Tile({ label, value, sub, children }: { label: string; value: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-muted">{sub}</p>}
      {children}
    </div>
  )
}

function HealthBadge({ h }: { h: Health }) {
  const s = HEALTH[h]
  return (
    <span className="inline-flex items-center gap-1 font-semibold" style={{ color: s.color }} title={s.hint}>
      {s.icon} {s.label}
    </span>
  )
}

function Kpis({ m, cohort, d }: { m: Metrics; cohort: CohortRow | null; d: Dashboard }) {
  const t = trendText(m.trend)
  const live = d.cohorts.filter((c) => c.status !== 'archived').length
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile label="Alunos na lista" value={num(m.students)} sub={`${num(m.pendingAccess)} pedido(s) de acesso aguardando`} />
      <Tile label="Contas ativadas" value={pct(m.activation.rate)} sub={`${num(m.linked)} de ${num(m.students)} · ${ci(m.activation.ci)}`} />
      <Tile label="Ativos na última semana completa" value={pct(m.lastWeek.rate)} sub={`${num(m.lastWeek.wau)} alunos · ${ci(m.lastWeek.ci)}`} />
      <Tile label="Tendência semanal (regressão)" value={t.short} sub={t.long} />
      <Tile label="Ativos em 28 dias" value={num(m.mau)} sub={`Média diária ÷ ativos em 28 dias (fidelidade): ${pct(m.stickiness)}`} />
      <Tile
        label="Meta do piloto"
        value={`${Math.min(m.pilot.weeksInRow, m.pilot.weeksNeeded)} de ${m.pilot.weeksNeeded}`}
        sub={`Semanas seguidas com ${pct(m.pilot.target)} ou mais dos alunos ativos`}
      >
        <div className="mt-2 h-2 rounded-full bg-parchment" aria-hidden>
          <div className="h-2 rounded-full" style={{ width: `${Math.min(1, m.pilot.weeksInRow / m.pilot.weeksNeeded) * 100}%`, background: 'var(--color-brand)' }} />
        </div>
      </Tile>
      <Tile label="Situação" value={<span className="text-2xl"><HealthBadge h={m.health} /></span>} sub={HEALTH[m.health].hint} />
      {cohort ? (
        <Tile
          label="Turma"
          value={STATUS[cohort.status] ?? cohort.status}
          sub={`${cohort.organization ?? 'Sem instituição'} · ${cohort.slug}${cohort.createdAt ? ` · criada em ${dmy(cohort.createdAt.slice(0, 10))}` : ''}`}
        />
      ) : (
        <Tile label="Turmas em funcionamento" value={num(live)} sub={`${num(d.pendingCohortRequests)} pedido(s) de turma aguardando aprovação`} />
      )}
    </div>
  )
}

function Charts({ m }: { m: Metrics }) {
  const complete = m.weeks.filter((w) => !w.partial)
  const partial = m.weeks.find((w) => w.partial)
  const forecast = m.forecast.values.map((v, i) => ({
    label: dm(m.forecast.weeks[i]!),
    value: v,
    lo: m.forecast.lower[i]!,
    hi: m.forecast.upper[i]!,
  }))
  const hasForecast = complete.length >= 3
  const engagementValues = m.weeks.map((w) => ENGAGEMENT.map((e) => w.engagement[e.key] ?? 0))
  const retentionCols = ['+1 sem.', '+2 sem.', '+3 sem.', '+4 sem.']
  const retentionRows = useMemo(() => m.retention.filter((r) => r.size > 0).map((r) => ({ label: `Semana de ${dm(r.cohortWeek)}`, size: r.size, values: r.rates })), [m])

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="min-w-0 xl:col-span-2">
        <ChartCard
          title="Alunos ativos por semana"
          subtitle={
            <>
              Proporção dos alunos da lista que usaram o site em cada semana (seg. a dom.).{' '}
              {hasForecast ? 'Tracejado: previsão de 4 semanas (Holt) com faixa de 95%.' : 'A previsão aparece com 3 semanas completas.'}
              {partial ? ` Semana em curso até agora: ${pct(partial.rate)} (${num(partial.wau)}).` : ''}
            </>
          }
          legend={
            <>
              <LegendItem color="var(--color-brand)" label="Semanas completas" />
              {hasForecast && <LegendItem color="var(--color-brand)" label="Previsão" dashed />}
              <LegendItem color="var(--color-gold-700)" label={`Meta do piloto (${pct(m.pilot.target)})`} dashed />
            </>
          }
          table={
            <DataTable
              head={['Semana', 'Ativos', '% da lista', 'Previsão', 'IC 95%']}
              rows={[
                ...m.weeks.map((w) => [`${dm(w.start)}${w.partial ? ' (em curso)' : ''}`, num(w.wau), pct(w.rate, 1), '', '']),
                ...(hasForecast ? forecast.map((f) => [`${f.label} (previsão)`, '', '', pct(f.value, 1), `${pct(f.lo)} a ${pct(f.hi)}`]) : []),
              ]}
            />
          }
        >
          <TrendChart
            points={complete.map((w) => ({ label: dm(w.start), value: w.rate, detail: `${num(w.wau)} de ${num(m.students)} alunos` }))}
            forecast={hasForecast ? forecast : []}
            target={m.pilot.target}
          />
        </ChartCard>
      </div>

      <ChartCard
        title="Alunos ativos por dia"
        subtitle="Últimos 28 dias. Um aluno conta uma vez por dia."
        table={<DataTable head={['Dia', 'Alunos ativos']} rows={m.dau.map((x) => [dmy(x.day), num(x.users)])} />}
      >
        <BarChart labels={m.dau.map((x) => dm(x.day))} series={[{ key: 'u', label: 'Alunos ativos', color: 'var(--color-brand)' }]} values={m.dau.map((x) => [x.users])} />
      </ChartCard>

      <ChartCard
        title="O que os alunos fazem"
        subtitle="Ações por semana, por tipo. Mostra quais partes do site sustentam o uso."
        legend={ENGAGEMENT.map((e) => <LegendItem key={e.key} color={e.color} label={e.label} />)}
        table={
          <DataTable
            head={['Semana', ...ENGAGEMENT.map((e) => e.label), 'Total']}
            rows={m.weeks.map((w, i) => [dm(w.start), ...engagementValues[i]!.map(num), num(engagementValues[i]!.reduce((a, b) => a + b, 0))])}
          />
        }
      >
        <BarChart labels={m.weeks.map((w) => dm(w.start))} series={ENGAGEMENT} values={engagementValues} />
      </ChartCard>

      <ChartCard
        title="Funil de adoção"
        subtitle="Da lista da turma até o uso habitual. Cada etapa em % da lista e da etapa anterior."
        table={
          <DataTable
            head={['Etapa', 'Alunos']}
            rows={[
              ['Na lista', num(m.funnel.lista)],
              ['Com conta', num(m.funnel.contas)],
              ['Ativos em 28 dias', num(m.funnel.ativos28)],
              ['Ativos em 7 dias', num(m.funnel.ativos7)],
              ['Habituais (4 semanas seguidas)', num(m.funnel.habituais)],
            ]}
          />
        }
      >
        <Funnel
          steps={[
            { label: 'Na lista', value: m.funnel.lista },
            { label: 'Com conta', value: m.funnel.contas },
            { label: 'Ativos em 28 dias', value: m.funnel.ativos28 },
            { label: 'Ativos em 7 dias', value: m.funnel.ativos7 },
            { label: 'Habituais', value: m.funnel.habituais, hint: 'Usaram o site em cada uma das últimas 4 semanas completas.' },
          ]}
        />
      </ChartCard>

      <ChartCard
        title="Retenção por semana de entrada"
        subtitle="Dos alunos que começaram a usar numa semana, quantos voltaram 1 a 4 semanas depois. Cor mais escura = mais retenção."
        table={
          <DataTable
            head={['Semana de entrada', 'Pessoas', ...retentionCols]}
            rows={retentionRows.map((r) => [r.label, num(r.size), ...r.values.map((v) => (v === null ? '–' : pct(v)))])}
          />
        }
      >
        {retentionRows.length ? <Heatmap rows={retentionRows} columns={retentionCols} /> : <p className="text-sm text-ink-muted">Ainda não há alunos novos nas semanas da janela.</p>}
      </ChartCard>
    </div>
  )
}

function CohortTable({ rows, onPick }: { rows: CohortRow[]; onPick: (id: string) => void }) {
  const sorted = [...rows].sort((a, b) => b.metrics.students - a.metrics.students)
  return (
    <section className="card p-4">
      <h2 className="text-lg">Turmas</h2>
      <p className="text-sm text-ink-muted">Clique no nome para ver só a turma. Linha: alunos ativos nas últimas semanas completas.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-muted">
              {['Turma', 'Instituição', 'Status', 'Alunos', 'Contas', 'Ativos (sem.)', 'Tendência', 'Meta', 'Últimas semanas', 'Situação'].map((h) => (
                <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const m = c.metrics
              return (
                <tr key={c.id} className="border-b border-line/60">
                  <td className="px-2 py-1.5">
                    <button type="button" className="text-left font-semibold text-brand hover:underline" onClick={() => onPick(c.id)}>
                      {c.name}
                    </button>
                    {c.isDefault && <span className="ml-1 text-xs text-ink-muted">(padrão)</span>}
                  </td>
                  <td className="px-2 py-1.5">{c.organization ?? '–'}</td>
                  <td className="px-2 py-1.5">{STATUS[c.status] ?? c.status}</td>
                  <td className="px-2 py-1.5 tabular-nums">{num(m.students)}</td>
                  <td className="px-2 py-1.5 tabular-nums">{pct(m.activation.rate)}</td>
                  <td className="px-2 py-1.5 tabular-nums">{pct(m.lastWeek.rate)} <span className="text-ink-muted">({num(m.lastWeek.wau)})</span></td>
                  <td className="px-2 py-1.5 tabular-nums" title={trendText(m.trend).long}>{trendText(m.trend).short}</td>
                  <td className="px-2 py-1.5 tabular-nums">{Math.min(m.pilot.weeksInRow, m.pilot.weeksNeeded)}/{m.pilot.weeksNeeded}</td>
                  <td className="px-2 py-1.5"><Sparkline values={m.weeks.filter((w) => !w.partial).slice(-8).map((w) => w.rate)} /></td>
                  <td className="px-2 py-1.5"><HealthBadge h={m.health} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Published({ m }: { m: Metrics }) {
  return (
    <section className="card p-4">
      <h2 className="text-lg">Publicado pela liderança (28 dias)</h2>
      <p className="text-sm text-ink-muted">Conteúdo novo é o que traz os alunos de volta; turma sem publicações tende a perder uso.</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {PUBLISHED.map((p) => (
          <div key={p.key}>
            <dt className="text-sm text-ink-muted">{p.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{num(m.published[p.key] ?? 0)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Methodology() {
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-semibold">Como os números são calculados</summary>
      <div className="mt-3 space-y-2 text-sm text-ink">
        <p><strong>Aluno ativo:</strong> aluno da lista (cursando) que entrou no site ou fez alguma ação no dia (tarefa concluída, revisão, compromisso pessoal na agenda, comentário ou post no mural). Liderança e admin contam como alunos; contas sem vínculo com a lista não contam.</p>
        <p><strong>Semanas:</strong> segunda a domingo, horário de Brasília. A semana em curso aparece separada e não entra nos modelos.</p>
        <p><strong>Intervalos de confiança (IC 95%):</strong> método de Wilson para proporções, adequado para turmas pequenas. Mostram a incerteza da taxa observada.</p>
        <p><strong>Tendência:</strong> regressão linear (mínimos quadrados) da proporção de ativos nas últimas até 8 semanas completas. A inclinação é dada em pontos percentuais por semana, com IC 95% pela distribuição t. Só é chamada de "significativa" quando o intervalo não cruza zero.</p>
        <p><strong>Previsão:</strong> suavização exponencial de Holt (nível α = 0,5 e tendência β = 0,3), 4 semanas à frente. A faixa usa ±1,96 × desvio dos erros de um passo × √h, limitada entre 0% e 100%. É indicativa: com poucas semanas a faixa é larga.</p>
        <p><strong>Fidelidade:</strong> média de ativos por dia nos últimos 28 dias dividida pelos ativos em 28 dias. Perto de 100% = uso diário; perto de 14% = cerca de uma vez por semana.</p>
        <p><strong>Meta do piloto:</strong> 70% dos alunos ativos por 8 semanas seguidas (plano de produto). <strong>Situação:</strong> saudável na meta e sem queda significativa; em risco abaixo de 40% ou em queda significativa; atenção nos demais casos.</p>
        <p><strong>Retenção:</strong> agrupa os alunos pela primeira semana com uso dentro da janela (a primeira semana da janela fica de fora, porque pode ser uso anterior).</p>
        <p><strong>Limites:</strong> o registro de dias de uso começou em 15/12/2026; antes disso, o histórico vem só das ações. No ambiente de testes os alunos são fictícios.</p>
      </div>
    </details>
  )
}
