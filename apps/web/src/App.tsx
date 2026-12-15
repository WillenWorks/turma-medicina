import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { useMe } from './auth/useMe'
import { AppShell } from './components/AppShell'
import { Brasao } from './components/Brasao'
import { ErrorState } from './components/States'
import { AdminPage } from './pages/AdminPage'
import { AgendaPage } from './pages/AgendaPage'
import { DisciplineDetailPage } from './pages/DisciplineDetailPage'
import { ProfessorsPage } from './pages/ProfessorsPage'
import { TasksPage } from './pages/TasksPage'
import { ClaimPage } from './pages/ClaimPage'
import { DisciplinesPage } from './pages/DisciplinesPage'
import { GroupsPage } from './pages/GroupsPage'
import { LoginGate } from './pages/GeneralAccessPage'
import { SetPasswordPage } from './pages/SetPasswordPage'
import { MorePage } from './pages/MorePage'
import { NotificationsPage } from './pages/NotificationsPage'
import { ToastProvider } from './components/Toasts'
import { SchedulePage } from './pages/SchedulePage'
import { SessionPage } from './pages/SessionPage'
import { TodayPage } from './pages/TodayPage'
import { SettingsPage } from './pages/SettingsPage'
import { SearchPage } from './pages/SearchPage'
import { useAppearanceSync } from './lib/preferences'
import { useBrandTheme } from './lib/brand'
import { DivisionsPage } from './pages/DivisionsPage'
import { HelpPage } from './pages/HelpPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { PublicLayout } from './pages/PublicLayout'
import { WallPage } from './pages/WallPage'
import { WallReportsPage } from './pages/WallReportsPage'
import { WallsPage } from './pages/WallsPage'
import { CreateCohortPage } from './pages/CreateCohortPage'
import { PlatformDashboardPage } from './pages/PlatformDashboardPage'
import { PlatformRequestsPage } from './pages/PlatformRequestsPage'
import { BuildCohortPage } from './pages/BuildCohortPage'

/** Abrem com ou sem login (link na tela de entrada). */
const PUBLIC_PAGES: Record<string, () => React.JSX.Element> = { '/ajuda': HelpPage, '/privacidade': PrivacyPage }

export function App() {
  const me = useMe()
  useAppearanceSync()
  useBrandTheme()

  const path = window.location.pathname.replace(/\/+$/, '')
  // Cadastro de turma (spec 0023): página própria da plataforma, sem a moldura da turma.
  if (path === '/criar-turma') return <CreateCohortPage />
  const PublicPage = PUBLIC_PAGES[path]
  if (PublicPage) {
    return (
      <PublicLayout>
        <PublicPage />
      </PublicLayout>
    )
  }

  if (me.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-emerald-900" aria-busy="true">
        <Brasao size={96} className="animate-pulse" />
      </div>
    )
  }
  // Com a cópia guardada (sem internet / servidor acordando), segue mostrando o site.
  if (me.isError && me.data === undefined) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </div>
    )
  }
  if (!me.data) return <LoginGate />
  if (me.data.status === 'needs_password') return <SetPasswordPage />
  if (me.data.status !== 'active') return <ClaimPage />

  return (
    <BrowserRouter>
      <ToastProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<TodayPage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="tarefas" element={<TasksPage />} />
          <Route path="disciplinas" element={<DisciplinesPage />} />
          <Route path="disciplina" element={<DisciplineDetailPage />} />
          <Route path="professores" element={<ProfessorsPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="avisos" element={<NotificationsPage />} />
          <Route path="turma" element={<GroupsPage />} />
          <Route path="mais" element={<MorePage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="buscar" element={<SearchPage />} />
          <Route path="aula" element={<SessionPage />} />
          <Route path="grade" element={<SchedulePage />} />
          <Route path="grupos" element={<WallsPage />} />
          <Route path="grupos/mural" element={<WallPage />} />
          <Route path="turma/divisoes" element={<DivisionsPage />} />
          <Route path="turma/montar" element={<BuildCohortPage />} />
          <Route path="admin/denuncias" element={<WallReportsPage />} />
          <Route path="plataforma/pedidos" element={<PlatformRequestsPage />} />
          <Route path="plataforma/painel" element={<PlatformDashboardPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </ToastProvider>
    </BrowserRouter>
  )
}
