import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, UserX, X } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { formatBytes, ROLE_LABELS, ROLES, type AccessRequestResponse, type AdminUserResponse, type Role, type RosterStudentResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { FormError } from '../components/Dialog'
import { RoleBadge } from '../components/RoleBadge'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { api, ApiError } from '../lib/api'
import { titleCase } from '../lib/format'

const TABS = [
  { id: 'pedidos', label: 'Pedidos de acesso' },
  { id: 'usuarios', label: 'Usuários' },
  { id: 'alunos', label: 'Alunos' },
  { id: 'arquivos', label: 'Arquivos' },
  { id: 'registro', label: 'Registro de ações' },
] as const

export function AdminPage() {
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const tab = params.get('aba') ?? 'pedidos'
  if (me && me.user.role !== 'admin') return <Navigate to="/" replace />

  return (
    <div>
      <h1 className="mb-4 text-3xl md:text-4xl">Painel do admin</h1>
      <div role="tablist" aria-label="Seções" className="mb-5 flex gap-1 overflow-x-auto rounded-lg bg-parchment p-1 sm:w-fit">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setParams({ aba: t.id })}
            className={`btn min-h-10 flex-1 text-sm whitespace-nowrap ${tab === t.id ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'pedidos' && <RequestsTab />}
      {tab === 'usuarios' && <UsersTab myId={me?.user.id ?? ''} />}
      {tab === 'alunos' && <RosterTab />}
      {tab === 'arquivos' && <StorageTab />}
      {tab === 'registro' && <AuditTab />}
    </div>
  )
}

function RequestsTab() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'requests'], queryFn: () => api.get<AccessRequestResponse[]>('/admin/access-requests') })
  const [needsConfirm, setNeedsConfirm] = useState<string | null>(null)
  const review = useMutation({
    mutationFn: (v: { id: string; approve: boolean; reassign?: boolean }) =>
      api.post('/admin/access-requests/review', { approve: v.approve, reassign: v.reassign ?? false }, { id: v.id }),
    onSuccess: () => setNeedsConfirm(null),
    onError: (err, v) => setNeedsConfirm(err instanceof ApiError && err.code === 'CONFLICT' ? v.id : null),
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  })

  if (q.isLoading) return <Skeleton />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  if (!q.data?.length) return <EmptyState title="Nenhum pedido pendente" icon={<Check size={28} />}>Quem não é reconhecido automaticamente aparece aqui.</EmptyState>

  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {q.data.map((r) => (
        <li key={r.id} className="card p-4">
          <p className="font-semibold">{r.user.name}</p>
          <p className="text-sm break-all text-ink-muted">{r.user.email}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-ink-muted">Matrícula</dt>
            <dd>{r.informedCodigo ?? '—'}</dd>
            <dt className="text-ink-muted">No relatório</dt>
            <dd>{r.student ? titleCase(r.student.nome) : 'não encontrada'}</dd>
            <dt className="text-ink-muted">Motivo</dt>
            <dd>{r.reason === 'already_linked' ? `Matrícula já usada por ${r.student?.linkedToName ?? 'outra conta'}` : 'Nome não confere'}</dd>
          </dl>
          {needsConfirm === r.id && <FormError error={review.error} />}
          <div className="mt-3 flex flex-wrap gap-2">
            {needsConfirm === r.id ? (
              <button type="button" onClick={() => review.mutate({ id: r.id, approve: true, reassign: true })} className="btn bg-gold-500 text-emerald-950 hover:bg-gold-300">
                Confirmar troca de conta
              </button>
            ) : (
              <button type="button" disabled={!r.student || review.isPending} onClick={() => review.mutate({ id: r.id, approve: true })} className="btn-primary">
                <Check size={18} aria-hidden /> Aprovar
              </button>
            )}
            <button type="button" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: false })} className="btn-ghost text-danger">
              <X size={18} aria-hidden /> Recusar
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}

function UsersTab({ myId }: { myId: string }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<AdminUserResponse[]>('/admin/users') })
  const action = useMutation({
    mutationFn: (v: { kind: 'role'; id: string; role: Role } | { kind: 'unlink' | 'revoke-sessions'; id: string }) =>
      v.kind === 'role' ? api.post('/admin/users/role', { role: v.role }, { id: v.id }) : api.post(`/admin/users/${v.kind}`, undefined, { id: v.id }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  })

  if (q.isLoading) return <Skeleton />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />

  return (
    <div>
      <p className="mb-3 text-sm text-ink-muted">
        E-mails em <code>ADMIN_EMAILS</code> / <code>LIDER_EMAILS</code> / <code>VICE_LIDER_EMAILS</code> no .env recebem o papel de novo a cada login.
      </p>
      <FormError error={action.error} />
      <div className="card mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-parchment/60 text-xs tracking-wide text-ink-muted uppercase">
            <tr>
              <th className="px-3 py-2">Pessoa</th>
              <th className="px-3 py-2">Matrícula</th>
              <th className="px-3 py-2">Papel</th>
              <th className="px-3 py-2">Último acesso</th>
              <th className="px-3 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {q.data?.map((u) => (
              <tr key={u.id}>
                <td className="px-3 py-2">
                  <p className="flex items-center gap-2 font-semibold">
                    {u.name} <RoleBadge role={u.role} />
                  </p>
                  <p className="text-xs break-all text-ink-muted">{u.email}</p>
                </td>
                <td className="px-3 py-2">{u.student ? `${titleCase(u.student.nome)} · ${u.student.codigo}` : <span className="text-ink-muted">sem vínculo</span>}</td>
                <td className="px-3 py-2">
                  <label className="sr-only" htmlFor={`role-${u.id}`}>Papel de {u.name}</label>
                  <select
                    id={`role-${u.id}`}
                    className="field min-h-10 w-auto"
                    value={u.role}
                    disabled={u.id === myId || action.isPending}
                    onChange={(e) => action.mutate({ kind: 'role', id: u.id, role: e.target.value as Role })}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2 text-ink-muted">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—'}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {u.id !== myId && (
                    <>
                      {u.student && (
                        <button
                          type="button"
                          onClick={() => window.confirm(`Desvincular a matrícula de ${u.name}? A pessoa sai do sistema e precisa confirmar a matrícula de novo.`) && action.mutate({ kind: 'unlink', id: u.id })}
                          className="btn-ghost min-h-9 px-2 text-sm"
                        >
                          <UserX size={16} aria-hidden /> Desvincular
                        </button>
                      )}
                      <button type="button" onClick={() => action.mutate({ kind: 'revoke-sessions', id: u.id })} className="btn-ghost min-h-9 px-2 text-sm">
                        Encerrar sessões
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function RosterTab() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'roster'], queryFn: () => api.get<RosterStudentResponse[]>('/admin/roster') })
  const [onlyMissing, setOnlyMissing] = useState(false)
  const setRole = useMutation({
    mutationFn: (v: { id: string; role: Role }) => api.post('/admin/students/role', { role: v.role }, { id: v.id }),
    onSettled: () => qc.invalidateQueries(),
  })
  if (q.isLoading) return <Skeleton />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const rows = (q.data ?? []).filter((s) => !onlyMissing || !s.linkedUser)
  const joined = (q.data ?? []).filter((s) => s.linkedUser).length

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p>
          <strong className="text-brand">{joined}</strong> de {q.data?.length ?? 0} alunos já entraram.
        </p>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="size-5 accent-emerald-700" />
          Só quem ainda não entrou
        </label>
      </div>
      <ul className="card divide-y divide-line">
        {rows.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
            <span className={`size-2.5 rounded-full ${s.linkedUser ? 'bg-teal-500' : 'bg-line'}`} aria-hidden />
            <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
              {titleCase(s.nome)} <RoleBadge role={s.role} />
            </span>
            <span className="text-ink-muted tabular-nums">{s.codigo}</span>
            {s.subgroupCode && <span className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-brand">{s.subgroupCode}</span>}
            <label className="sr-only" htmlFor={`sr-${s.id}`}>Papel de {titleCase(s.nome)}</label>
            <select
              id={`sr-${s.id}`}
              className="field min-h-9 w-auto py-0 text-sm"
              value={s.role}
              disabled={setRole.isPending}
              onChange={(e) => setRole.mutate({ id: s.id, role: e.target.value as Role })}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <span className="w-full text-xs break-all text-ink-muted sm:w-64 sm:text-right">{s.linkedUser?.email ?? 'ainda não entrou — o papel vale no 1º acesso'}</span>
          </li>
        ))}
      </ul>
      <FormError error={setRole.error} />
    </div>
  )
}

interface StorageUsage {
  enabled: boolean
  usedBytes: number
  limitBytes: number
}

/** Espaço dos arquivos enviados (Supabase Storage, spec 0009) e teste de ponta a ponta. */
function StorageTab() {
  const q = useQuery({ queryKey: ['admin', 'storage'], queryFn: () => api.get<StorageUsage>('/admin/storage') })
  const test = useMutation({ mutationFn: () => api.post<{ ok: boolean; step: string; detail?: string }>('/admin/storage/test') })
  if (q.isLoading) return <Skeleton />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const u = q.data
  if (!u) return null
  const pct = Math.min(100, Math.round((u.usedBytes / u.limitBytes) * 100))

  return (
    <div className="card max-w-xl space-y-4 p-5">
      {!u.enabled && (
        <p className="rounded-lg bg-gold-100 px-3 py-2 text-sm">
          Envio de arquivos desligado: falta configurar <code>STORAGE_DRIVER=local</code> (servidor próprio) ou <code>SUPABASE_URL</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code>. Os links do Drive funcionam normalmente.
        </p>
      )}
      <div>
        <p className="mb-1 font-semibold">
          {formatBytes(u.usedBytes)} de {formatBytes(u.limitBytes)} usados ({pct}%)
        </p>
        <div className="h-3 overflow-hidden rounded-full bg-parchment" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Espaço usado">
          <div className={`h-full ${pct >= 90 ? 'bg-danger' : 'bg-teal-500'}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm text-ink-muted">
          Só arquivos pequenos (até 10 MB) ficam aqui. Livros e arquivos grandes vão para o Drive da turma, como link. Apagar um material libera o espaço.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => test.mutate()} disabled={test.isPending || !u.enabled} className="btn-ghost border border-line text-sm">
          {test.isPending ? 'Testando…' : 'Testar envio de arquivos'}
        </button>
        {test.data && (
          <p role="status" className={`text-sm font-semibold ${test.data.ok ? 'text-brand' : 'text-danger'}`}>
            {test.data.ok ? 'Tudo certo: enviou, abriu e apagou um arquivo de teste.' : `Falhou na etapa “${test.data.step}”${test.data.detail ? `: ${test.data.detail}` : ''}`}
          </p>
        )}
        <FormError error={test.error} />
      </div>
    </div>
  )
}

interface AuditItem {
  id: string
  label: string
  targetId: string | null
  ok: boolean
  status: number
  createdAt: string
  actorName: string
  actorRole: Role | null
}

const PAGE = 50
const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

/** Registro das ações de administração (spec 0029): quem fez o quê e quando. Só leitura. */
function AuditTab() {
  const [offset, setOffset] = useState(0)
  const q = useQuery({
    queryKey: ['admin-audit', offset],
    queryFn: async () => (await api.post<{ items: AuditItem[] }>('/admin/audit/list', { offset, limit: PAGE })).items,
  })
  if (q.isLoading) return <Skeleton />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const items = q.data ?? []
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">
        Ações de administração e liderança feitas no site (pedidos de acesso, papéis, lista de alunos, disciplinas, convites, marca,
        período) e exclusões de conta. Guarda só quem fez, o quê e quando, nunca o conteúdo enviado.
      </p>
      {items.length === 0 ? (
        <EmptyState title="Nenhuma ação registrada ainda." />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3 text-sm">
              <span className="font-semibold">{i.label}</span>
              {!i.ok && <span className="rounded-full bg-danger/10 px-2 text-xs font-semibold text-danger">recusada ({i.status})</span>}
              <span className="text-ink-muted">
                {i.actorName}
                {i.actorRole ? ` · ${ROLE_LABELS[i.actorRole]}` : ''} · {when.format(new Date(i.createdAt))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        {offset > 0 && <button type="button" className="btn-ghost" onClick={() => setOffset(Math.max(0, offset - PAGE))}>Mais recentes</button>}
        {items.length === PAGE && <button type="button" className="btn-ghost" onClick={() => setOffset(offset + PAGE)}>Mais antigas</button>}
      </div>
    </div>
  )
}
