import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, GraduationCap } from 'lucide-react'
import { Link } from 'react-router'
import type { AgendaItem, PaginationData, TaskResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { AgendaItemCard } from '../components/AgendaItemCard'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { InstallApp } from '../components/InstallApp'
import { ReviewsToday } from '../components/ReviewsToday'
import { TaskCard } from '../components/TaskCard'
import { api } from '../lib/api'
import { formatDayLong, localDateOf, rangeDays, relativeDay, todayLocal } from '../lib/dates'

const LOOKAHEAD_DAYS = 14
const TODAY_TASKS = 5

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function TodayPage() {
  const { data: me } = useMe()
  const today = todayLocal()
  const range = rangeDays(today, LOOKAHEAD_DAYS)
  const agenda = useQuery({ queryKey: ['agenda', range.from, range.to], queryFn: () => api.get<AgendaItem[]>('/agenda', range) })

  const pendingTasks = useQuery({
    queryKey: ['tasks', 'pendentes', 'hoje'],
    queryFn: () => api.post<PaginationData<TaskResponse>>('/tasks/list', { filter: 'pendentes', offset: 0, limit: TODAY_TASKS }),
  })

  const items = agenda.data ?? []
  const now = Date.now()
  const todayItems = items.filter((i) => localDateOf(i.startsAt) === today)
  const next = todayItems.find((i) => new Date(i.endsAt ?? i.startsAt).getTime() > now)
  const exams = items.filter((i) => i.type === 'prova' || i.type === 'trabalho')

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold tracking-wide text-gold-700 uppercase first-letter:uppercase">{formatDayLong(today)}</p>
        <h1 className="text-3xl md:text-4xl">
          {greeting()}, {me?.user.name.split(' ')[0]}
        </h1>
      </header>

      <InstallApp dismissible />

      {agenda.isLoading && <Skeleton />}
      {agenda.isError && <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />}

      {agenda.isSuccess && (
        <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
          <section aria-labelledby="hoje">
            <h2 id="hoje" className="mb-3 text-2xl">Hoje</h2>
            {todayItems.length === 0 ? (
              <EmptyState title="Nada na agenda de hoje" icon={<CalendarCheck size={28} />}>
                Aproveite para revisar. Quando a grade da turma for cadastrada, suas aulas aparecem aqui.
              </EmptyState>
            ) : (
              <ol className="space-y-3">
                {todayItems.map((item) => (
                  <li key={item.id} className={item === next ? 'relative' : ''}>
                    {item === next && <span className="mb-1 block text-xs font-bold tracking-wide text-teal-500 uppercase">Agora / próxima</span>}
                    <AgendaItemCard item={item} />
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-6">
              <ReviewsToday />
            </div>
          </section>

          <section aria-labelledby="provas" className="lg:sticky lg:top-8 lg:self-start">
            <h2 id="provas" className="mb-3 text-2xl">Provas e entregas</h2>
            {exams.length === 0 ? (
              <EmptyState title={`Nenhuma prova nos próximos ${LOOKAHEAD_DAYS} dias`} icon={<GraduationCap size={28} />} />
            ) : (
              <ul className="space-y-3">
                {exams.map((item) => (
                  <li key={item.id}>
                    <p className="mb-1 text-xs font-bold tracking-wide text-gold-700 uppercase">{relativeDay(item.startsAt)}</p>
                    <AgendaItemCard item={item} compact />
                  </li>
                ))}
              </ul>
            )}
            <Link to="/agenda" className="btn-ghost mt-2 -ml-4">
              Ver agenda completa →
            </Link>

            <h2 className="mt-6 mb-3 text-2xl">Pendências</h2>
            {pendingTasks.data && pendingTasks.data.items.length === 0 ? (
              <p className="text-sm text-ink-muted">Nenhuma tarefa pendente. 🎉</p>
            ) : (
              <ul className="space-y-3">
                {pendingTasks.data?.items.map((t) => (
                  <li key={t.id}>
                    <TaskCard task={t} />
                  </li>
                ))}
              </ul>
            )}
            {(pendingTasks.data?.total ?? 0) > TODAY_TASKS && (
              <Link to="/tarefas" className="btn-ghost mt-2 -ml-4">
                Ver todas as {pendingTasks.data?.total} pendências →
              </Link>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
