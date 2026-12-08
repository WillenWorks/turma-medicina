import { BellOff, MessagesSquare, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { WallSpaceSummary } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { StudyGroupDialog, type StudyGroupDraft } from '../components/wall/StudyGroupDialog'
import { TermsGate } from '../components/wall/TermsGate'
import { SPACE_KIND_LABELS, timeAgo, useWalls } from '../lib/wall'

/** Menu → Grupos: meus murais (turma, subturma, divisões e grupos de estudo). Spec 0018. */
export function WallsPage() {
  const { data: me } = useMe()
  const q = useWalls()
  const [params, setParams] = useSearchParams()
  // Atalho da tela da aula: /grupos?novo=1&nome=…&fim=…&disciplina=…&alunos=id,id
  const fromLink: StudyGroupDraft | null = params.get('novo')
    ? {
        name: params.get('nome') ?? '',
        endsOn: params.get('fim'),
        disciplineId: params.get('disciplina'),
        studentIds: params.get('alunos')?.split(',').filter(Boolean) ?? [],
      }
    : null
  const [creating, setCreating] = useState(false)
  const dialogOpen = creating || fromLink !== null
  const closeDialog = () => {
    setCreating(false)
    if (fromLink) setParams({}, { replace: true })
  }

  const studentId = me?.student?.id ?? null
  const spaces = q.data?.spaces ?? []
  const classes = spaces.filter((s) => s.kind !== 'estudo')
  const active = spaces.filter((s) => s.kind === 'estudo' && !s.ended)
  const ended = spaces.filter((s) => s.kind === 'estudo' && s.ended)

  return (
    <div className="max-w-3xl">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">Grupos</h1>
        {q.data?.acceptedTerms && studentId && (
          <button type="button" onClick={() => setCreating(true)} className="btn-primary">
            <Plus size={18} aria-hidden /> Novo grupo de estudo
          </button>
        )}
      </div>
      <p className="mb-6 text-ink-muted">Murais da sua turma, subturma, divisões e grupos de estudo. Só os membros de cada mural leem o que é postado.</p>

      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && !studentId && <EmptyState title="O mural é para alunos com matrícula vinculada." />}
      {q.data && studentId && !q.data.acceptedTerms && <TermsGate version={q.data.termsVersion} />}

      {q.data?.acceptedTerms && studentId && (
        <div className="space-y-8">
          <SpaceList title="Turmas" spaces={classes} />
          <section>
            <h2 className="mb-3 text-2xl">Grupos de estudo</h2>
            {active.length === 0 ? (
              <EmptyState title="Nenhum grupo de estudo ativo." icon={<MessagesSquare size={28} />}>
                Crie um para o PBL ou para estudar com colegas. Na tela da aula, o seu grupo de trabalho tem o atalho “Abrir mural deste grupo”.
              </EmptyState>
            ) : (
              <SpaceCards spaces={active} />
            )}
          </section>
          {ended.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold text-ink-muted">Encerrados ({ended.length}) — só leitura, excluídos 6 meses após o fim</summary>
              <div className="mt-3">
                <SpaceCards spaces={ended} />
              </div>
            </details>
          )}
        </div>
      )}

      {studentId && dialogOpen && (
        <StudyGroupDialog key={params.toString()} open={dialogOpen} onClose={closeDialog} draft={fromLink ?? undefined} myStudentId={studentId} />
      )}
    </div>
  )
}

function SpaceList({ title, spaces }: { title: string; spaces: WallSpaceSummary[] }) {
  if (spaces.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-2xl">{title}</h2>
      <SpaceCards spaces={spaces} />
    </section>
  )
}

function SpaceCards({ spaces }: { spaces: WallSpaceSummary[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {spaces.map((s) => (
        <li key={s.space}>
          <Link to={`/grupos/mural?space=${s.space}`} className="card flex min-h-20 flex-col justify-center gap-1 p-4 hover:ring-2 hover:ring-gold-300">
            <span className="flex items-center gap-2">
              <span className="font-bold text-brand-strong">{s.name}</span>
              {s.muted && <BellOff size={14} className="text-ink-muted" aria-label="silenciado" />}
              {s.unread > 0 && (
                <span className="ml-auto rounded-full bg-gold-500 px-2 text-xs font-bold leading-5 text-emerald-950" aria-label={`${s.unread} novas`}>
                  {s.unread > 99 ? '99+' : s.unread}
                </span>
              )}
            </span>
            <span className="text-sm text-ink-muted">
              {SPACE_KIND_LABELS[s.kind]}
              {s.disciplineName ? ` · ${s.disciplineName}` : ''} · {s.memberCount} {s.memberCount === 1 ? 'pessoa' : 'pessoas'}
              {s.lastPostAt ? ` · última postagem ${timeAgo(s.lastPostAt)}` : ''}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
