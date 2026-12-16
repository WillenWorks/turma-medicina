import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightCircle, BookOpen, CalendarCog, Copy, Link2, Palette, Pencil, Trash2, Upload } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router'
import { canPublish, type DisciplineResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { useAuthOptions } from '../lib/cohort'
import { Brasao } from '../components/Brasao'

/** Montar a turma pelo site (spec 0024): disciplinas e importação de alunos. Grade e professores têm telas próprias. */

interface PreviewRow {
  line: number
  codigo: string
  nome: string
  turma: string
  subturma: string
  situacao: string
  action: 'novo' | 'atualizar' | 'erro'
  problems: string[]
}
interface Preview {
  rows: PreviewRow[]
  summary: { novos: number; atualizar: number; erros: number }
}

const DISCIPLINES = ['disciplines']
const message = (err: unknown) => (err instanceof Error ? err.message : 'Não foi possível concluir.')

export function BuildCohortPage() {
  const { data: me } = useMe()
  if (!me || !canPublish(me.user.role)) return <p className="card p-4">Só a liderança da turma monta a turma.</p>
  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl md:text-4xl">Montar a turma</h1>
        <p className="mt-1 text-ink-muted">
          Ordem sugerida: disciplinas, depois a{' '}
          <Link to="/grade" className="underline">
            grade semanal
          </Link>{' '}
          e os{' '}
          <Link to="/professores" className="underline">
            professores
          </Link>
          , e por fim a lista de alunos.
        </p>
      </div>
      <DisciplinesSection />
      <ImportSection />
      {me.user.role === 'admin' && <BrandingSection />}
      {me.user.role === 'admin' && <AdvanceTermSection />}
      {me.user.role === 'admin' && <InvitesSection />}
    </div>
  )
}

function DisciplinesSection() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: DISCIPLINES, queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const [editing, setEditing] = useState<DisciplineResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (body: Record<string, string>) =>
      editing ? api.post('/disciplines/update', body, { id: editing.id }) : api.post('/disciplines/create', body),
    onSuccess: () => {
      setEditing(null)
      setError(null)
      void qc.invalidateQueries({ queryKey: DISCIPLINES })
    },
    onError: (err) => setError(message(err)),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.post('/disciplines/delete', {}, { id }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: DISCIPLINES }),
    onError: (err) => setError(message(err)),
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body: Record<string, string> = { code: String(f.get('code') ?? ''), name: String(f.get('name') ?? ''), shortName: String(f.get('shortName') ?? '') }
    const color = String(f.get('color') ?? '')
    if (editing || color !== '#000000') body.color = color
    save.mutate(body, { onSuccess: () => (e.target as HTMLFormElement).reset() })
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-xl">
        <BookOpen size={20} aria-hidden /> Disciplinas
      </h2>
      {q.isLoading && <Skeleton lines={2} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <p className="mt-2 text-ink-muted">Nenhuma disciplina ainda.</p>}
      <ul className="mt-3 divide-y divide-line">
        {q.data?.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-2">
            <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: d.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <strong>{d.shortName}</strong> <span className="text-sm text-ink-muted">· {d.name} · {d.code}</span>
            </span>
            <button type="button" className="btn-ghost min-h-10 px-2" aria-label={`Editar ${d.name}`} onClick={() => setEditing(d)}>
              <Pencil size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="btn-ghost min-h-10 px-2 text-danger"
              aria-label={`Excluir ${d.name}`}
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Excluir ${d.name}? Os horários dela na grade também saem.`)) remove.mutate(d.id)
              }}
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      <form key={editing?.id ?? 'nova'} onSubmit={submit} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <p className="font-semibold sm:col-span-2">{editing ? `Editar ${editing.name}` : 'Nova disciplina'}</p>
        <div>
          <label className="label" htmlFor="d-name">Nome</label>
          <input id="d-name" name="name" required maxLength={120} className="field" defaultValue={editing?.name} placeholder="Anatomia Humana" />
        </div>
        <div>
          <label className="label" htmlFor="d-short">Nome curto (opcional)</label>
          <input id="d-short" name="shortName" maxLength={24} className="field" defaultValue={editing?.shortName} placeholder="Anatomia" />
        </div>
        <div>
          <label className="label" htmlFor="d-code">Código</label>
          <input id="d-code" name="code" required maxLength={16} className="field uppercase" defaultValue={editing?.code} placeholder="MED01" />
        </div>
        <div>
          <label className="label" htmlFor="d-color">Cor {editing ? '' : '(opcional)'}</label>
          <input id="d-color" name="color" type="color" className="field h-11 p-1" defaultValue={editing?.color ?? '#000000'} />
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger sm:col-span-2">
            {error}
          </p>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : editing ? 'Salvar' : 'Adicionar disciplina'}
          </button>
          {editing && (
            <button type="button" className="btn-ghost border border-line" onClick={() => setEditing(null)}>
              Cancelar
            </button>
          )}
        </div>
      </form>
      <p className="mt-3 text-sm text-ink-muted">
        Depois de cadastrar as disciplinas, monte os horários em{' '}
        <Link to="/grade" className="inline-flex items-center gap-1 underline">
          <CalendarCog size={14} aria-hidden /> Grade semanal
        </Link>
        .
      </p>
    </section>
  )
}

const ACTION_LABEL = { novo: 'Novo', atualizar: 'Atualizar', erro: 'Erro' } as const

function ImportSection() {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const check = useMutation({
    mutationFn: () => api.post<Preview>('/students/import/preview', { text }),
    onSuccess: (p) => {
      setPreview(p)
      setError(null)
      setResult(null)
    },
    onError: (err) => {
      setPreview(null)
      setError(message(err))
    },
  })
  const apply = useMutation({
    mutationFn: () => api.post<{ created: number; updated: number }>('/students/import/apply', { text }),
    onSuccess: (r) => {
      setResult(`Pronto: ${r.created} aluno(s) novo(s) e ${r.updated} atualizado(s). Eles já podem entrar com o e-mail institucional.`)
      setPreview(null)
      setText('')
      void qc.invalidateQueries()
    },
    onError: (err) => setError(message(err)),
  })

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setText(await file.text())
    setPreview(null)
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-xl">
        <Upload size={20} aria-hidden /> Importar alunos
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Cole a lista direto da planilha (Excel ou Google Planilhas) ou escolha um arquivo .csv. A primeira linha precisa ter os títulos:{' '}
        <code>matricula</code>, <code>nome</code> e, se quiser, <code>turma</code>, <code>subturma</code> e <code>situacao</code>. Quem já está
        na lista é atualizado pela matrícula. Nada é gravado antes de você conferir a prévia.
      </p>
      <label className="label mt-3" htmlFor="roster-text">Planilha</label>
      <textarea
        id="roster-text"
        className="field min-h-40 font-mono text-sm"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setPreview(null)
        }}
        placeholder={'matricula\tnome\tturma\tsubturma\n123456\tAna Souza\tA\tA1'}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="btn-ghost cursor-pointer border border-line">
          Escolher arquivo .csv
          <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => void pickFile(e)} />
        </label>
        <button type="button" className="btn-primary" disabled={!text.trim() || check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? 'Conferindo…' : 'Conferir'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {result && <p className="mt-3 font-semibold text-brand">{result}</p>}

      {preview && (
        <div className="mt-4">
          <p className="font-semibold">
            {preview.summary.novos} novo(s) · {preview.summary.atualizar} para atualizar · {preview.summary.erros} com erro
          </p>
          <div className="mt-2 max-h-96 overflow-auto rounded-lg border border-line">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-parchment">
                <tr>
                  <th className="p-2">Linha</th>
                  <th className="p-2">Matrícula</th>
                  <th className="p-2">Nome</th>
                  <th className="p-2">Turma</th>
                  <th className="p-2">Situação</th>
                  <th className="p-2">O que acontece</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.line} className={`border-t border-line ${r.action === 'erro' ? 'bg-red-50 dark:bg-red-950/30' : ''}`}>
                    <td className="p-2">{r.line}</td>
                    <td className="p-2">{r.codigo}</td>
                    <td className="p-2">{r.nome}</td>
                    <td className="p-2">{[r.turma, r.subturma].filter(Boolean).join(' / ')}</td>
                    <td className="p-2">{r.situacao}</td>
                    <td className="p-2">
                      {ACTION_LABEL[r.action]}
                      {r.problems.length > 0 && `: ${r.problems.join(', ')}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.summary.erros > 0 ? (
            <p className="mt-2 text-sm text-danger">Corrija as linhas com erro na planilha e confira de novo.</p>
          ) : (
            <button type="button" className="btn-primary mt-3" disabled={apply.isPending} onClick={() => apply.mutate()}>
              {apply.isPending ? 'Importando…' : `Importar ${preview.rows.length} aluno(s)`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

interface InviteItem {
  id: string
  label: string
  state: 'ativo' | 'expirado' | 'esgotado' | 'revogado'
  expiresAt: string
  uses: number
  maxUses: number
}
const INVITES = ['invites']
const STATE_LABEL = { ativo: 'Ativo', expirado: 'Expirado', esgotado: 'Esgotado', revogado: 'Cancelado' } as const

/** Convite por link (spec 0025): para quem não tem o e-mail institucional da turma. */
function InvitesSection() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: INVITES, queryFn: async () => (await api.post<{ items: InviteItem[] }>('/invites/list', {})).items })
  const [created, setCreated] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: (body: { label: string; days: number; maxUses: number }) => api.post<{ url: string }>('/invites/create', body),
    onSuccess: (r) => {
      setCreated(r.url)
      setCopied(false)
      setError(null)
      void qc.invalidateQueries({ queryKey: INVITES })
    },
    onError: (err) => setError(message(err)),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => api.post('/invites/revoke', {}, { id }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: INVITES }),
    onError: (err) => setError(message(err)),
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    create.mutate({ label: String(f.get('label') ?? ''), days: Number(f.get('days') ?? 14), maxUses: Number(f.get('maxUses') ?? 200) })
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-xl">
        <Link2 size={20} aria-hidden /> Convites por link
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Para quem não tem o e-mail institucional da turma. O link libera entrar com qualquer e-mail; a pessoa ainda confirma a matrícula
        (precisa estar na lista de alunos) ou vira um pedido de acesso para você aprovar no Painel do admin.
      </p>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <label className="label" htmlFor="i-label">Para quem (opcional)</label>
          <input id="i-label" name="label" maxLength={80} className="field" placeholder="Ex.: alunos transferidos" />
        </div>
        <div>
          <label className="label" htmlFor="i-days">Vale por (dias)</label>
          <input id="i-days" name="days" type="number" min={1} max={60} defaultValue={14} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="i-uses">Máximo de pessoas</label>
          <input id="i-uses" name="maxUses" type="number" min={1} max={1000} defaultValue={200} className="field" />
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn-primary w-full" disabled={create.isPending}>
            {create.isPending ? 'Criando…' : 'Criar link'}
          </button>
        </div>
      </form>
      {created && (
        <div className="mt-3 rounded-lg bg-gold-100 p-3 text-sm">
          <p className="font-semibold">Link criado. Copie agora: ele não aparece de novo.</p>
          <p className="mt-1 break-all font-mono">{created}</p>
          <button
            type="button"
            className="btn-ghost mt-2 border border-line"
            onClick={() => void navigator.clipboard.writeText(created).then(() => setCopied(true))}
          >
            <Copy size={16} aria-hidden /> {copied ? 'Copiado' : 'Copiar link'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-line">
        {q.data?.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <strong>{i.label || 'Convite'}</strong> · {STATE_LABEL[i.state]} · {i.uses}/{i.maxUses} usos · até{' '}
              {new Date(i.expiresAt).toLocaleDateString('pt-BR')}
            </span>
            {i.state === 'ativo' && (
              <button type="button" className="btn-ghost border border-line" disabled={revoke.isPending} onClick={() => revoke.mutate(i.id)}>
                Cancelar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const DEFAULT_BRAND = '#0d4a3c'
const MAX_LOGO_BYTES = 200 * 1024

/** Reduz a imagem escolhida para no máximo 320 px e devolve como data URL (PNG; se ficar grande, WebP ou JPG). */
async function shrinkLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Use uma imagem PNG, JPG ou WebP.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível abrir a imagem.'))
      el.src = url
    })
    const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const bytes = (dataUrl: string) => Math.ceil(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4)
    for (const [type, quality] of [['image/png', undefined], ['image/webp', 0.9], ['image/jpeg', 0.85]] as const) {
      const out = canvas.toDataURL(type, quality)
      if (out.startsWith(`data:${type}`) && bytes(out) <= MAX_LOGO_BYTES) return out
    }
    throw new Error('Imagem grande demais mesmo reduzida.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Marca da turma (spec 0026): nome, frase, cor e brasão. Só o admin da turma. */
function BrandingSection() {
  const qc = useQueryClient()
  const { cohort } = useAuthOptions()
  const [name, setName] = useState(cohort.name)
  const [tagline, setTagline] = useState(cohort.tagline)
  const [color, setColor] = useState(cohort.color ?? DEFAULT_BRAND)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const save = useMutation({
    mutationFn: (body: { displayName?: string; tagline?: string; color?: string | null; logo?: string | null }) =>
      api.post('/cohort/branding', body),
    onSuccess: () => {
      setError(null)
      setSaved(true)
      void qc.invalidateQueries({ queryKey: ['auth-options'] })
    },
    onError: (err) => {
      setSaved(false)
      setError(message(err))
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    save.mutate({ displayName: name, tagline, color: color.toLowerCase() === DEFAULT_BRAND ? null : color })
  }

  async function pickLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      save.mutate({ logo: await shrinkLogo(file) })
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-xl">
        <Palette size={20} aria-hidden /> Marca da turma
      </h2>
      <p className="mt-1 text-sm text-ink-muted">Nome, frase, cor e brasão que todos da turma veem no site e na tela de entrada.</p>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-name">Nome da turma</label>
          <input id="b-name" className="field" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="b-tagline">Frase (aparece abaixo do nome)</label>
          <input id="b-tagline" className="field" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={120} />
        </div>
        <div>
          <label className="label" htmlFor="b-color">Cor principal</label>
          <div className="flex items-center gap-2">
            <input
              id="b-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-surface p-1"
            />
            <span className="font-mono text-sm">{color}</span>
            {color.toLowerCase() !== DEFAULT_BRAND && (
              <button type="button" className="btn-ghost text-sm" onClick={() => setColor(DEFAULT_BRAND)}>
                Voltar ao verde
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Cores muito claras são escurecidas para o texto continuar legível.</p>
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn-primary w-full" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : 'Salvar nome e cor'}
          </button>
        </div>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4">
        <div className="rounded-lg bg-emerald-900 p-2">
          <Brasao size={56} />
        </div>
        <div className="space-y-2">
          <p className="text-sm text-ink-muted">Brasão: imagem PNG, JPG ou WebP (é reduzida para 320 px). Sem imagem, aparece o selo do MemoryMed (claro ou escuro, conforme o modo do site).</p>
          <div className="flex flex-wrap gap-2">
            <label className="btn-ghost cursor-pointer">
              <Upload size={18} aria-hidden /> Enviar imagem
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pickLogo(e)} />
            </label>
            {cohort.crest === 'logo' && (
              <button type="button" className="btn-ghost text-danger" onClick={() => save.mutate({ logo: null })} disabled={save.isPending}>
                <Trash2 size={18} aria-hidden /> Tirar imagem
              </button>
            )}
          </div>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      {saved && !error && <p className="mt-3 text-sm text-brand" role="status">Marca salva.</p>}
    </section>
  )
}

interface TermOverview {
  current: { id: string; label: string; periodNumber: number; startsOn: string }
  next: { label: string; periodNumber: number }
  counts: { groups: number; students: number; disciplines: number }
}

/** Passagem de período (spec 0028): cria o próximo período com as mesmas turmas e alunos. Só o admin. */
function AdvanceTermSection() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['terms-overview'], queryFn: () => api.get<TermOverview>('/terms/overview') })
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const advance = useMutation({
    mutationFn: (body: { currentTermId: string; label: string; startsOn: string; copyDisciplines: boolean }) =>
      api.post<{ groups: number; students: number; disciplines: number }>('/terms/advance', body),
    onSuccess: (r, body) => {
      setError(null)
      setOpen(false)
      setConfirm(false)
      setDone(`${body.label} criado: ${r.groups} turmas e subturmas, ${r.students} alunos${r.disciplines ? `, ${r.disciplines} disciplinas` : ''}.`)
      // O período mudou: tudo o que depende dele precisa ser lido de novo.
      void qc.invalidateQueries()
    },
    onError: (err) => setError(message(err)),
  })

  if (q.isLoading) return <Skeleton lines={2} />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const o = q.data!

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    advance.mutate({
      currentTermId: o.current.id,
      label: String(f.get('label') ?? ''),
      startsOn: String(f.get('startsOn') ?? ''),
      copyDisciplines: f.get('copyDisciplines') === 'on',
    })
  }

  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 text-xl">
        <ArrowRightCircle size={20} aria-hidden /> Passar para o próximo período
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Período atual: <strong>{o.current.label}</strong> ({o.counts.groups} turmas e subturmas, {o.counts.students} alunos cursando,{' '}
        {o.counts.disciplines} disciplinas).
      </p>
      {done && <p className="mt-3 rounded-lg bg-teal-100 p-3 text-sm" role="status">{done}</p>}
      {!open ? (
        <button type="button" className="btn-ghost mt-3" onClick={() => { setOpen(true); setDone(null) }}>
          Preparar o próximo período
        </button>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
            <li>O novo período começa com as mesmas turmas e subturmas, e com os alunos que estão cursando.</li>
            <li>A grade semanal começa vazia: monte os horários do novo período em Grade semanal.</li>
            <li>Tudo do período atual fica guardado. O que foi publicado para uma turma ou subturma, as disciplinas e os murais do período atual saem da tela dos alunos; o que foi publicado para todos continua.</li>
            <li>Não dá para desfazer pelo site.</li>
          </ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="t-label">Nome do novo período</label>
              <input id="t-label" name="label" className="field" defaultValue={o.next.label} minLength={2} maxLength={60} required />
            </div>
            <div>
              <label className="label" htmlFor="t-start">Começa em</label>
              <input id="t-start" name="startsOn" type="date" className="field" min={o.current.startsOn} required />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="copyDisciplines" className="mt-1" />
            <span>Copiar as disciplinas e os professores (sem horários). Deixe desmarcado se as disciplinas mudam.</span>
          </label>
          <label className="flex items-start gap-2 text-sm font-semibold">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1" />
            <span>Entendi que a turma inteira passa para o novo período agora.</span>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={!confirm || advance.isPending}>
              {advance.isPending ? 'Passando…' : 'Passar de período'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    </section>
  )
}
