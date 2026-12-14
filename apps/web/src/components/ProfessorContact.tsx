import { useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { professorMailtoUrl, professorMessage, professorWhatsappUrl, type ProfessorResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { api } from '../lib/api'

/** Lista de professores com contatos (spec 0021); a mesma consulta serve a grade, as disciplinas e a aula. */
export function useProfessors() {
  return useQuery({ queryKey: ['professors'], queryFn: () => api.get<ProfessorResponse[]>('/professors'), staleTime: 5 * 60_000 })
}

export function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-.9 1.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.5 13.5 0 0 0 5.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.1-.3-.2-.6-.3ZM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.3a8.3 8.3 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.3 8.3 0 1 1 12 20.3Z" />
    </svg>
  )
}

/**
 * Botões "WhatsApp" e "E-mail" com a mensagem pronta: "Olá, professor X. Sou [aluno] e queria conversar sobre a
 * disciplina [disciplina do clique]". Sem contato cadastrado, não mostra nada.
 */
export function ProfessorContactButtons({
  professor,
  disciplineName,
  compact = false,
}: {
  professor: Pick<ProfessorResponse, 'name' | 'title' | 'emails' | 'whatsapp'>
  disciplineName?: string | null
  compact?: boolean
}) {
  const { data: me } = useMe()
  if (!professor.whatsapp && professor.emails.length === 0) return null
  const studentName = me?.student?.nome ?? me?.user.name ?? ''
  const text = professorMessage({ professorName: professor.name, title: professor.title, studentName, disciplineName })
  const size = compact ? 'min-h-9 px-2.5 text-sm' : 'text-sm'
  const who = `${professor.title} ${professor.name}`

  return (
    <span className="inline-flex flex-wrap gap-2">
      {professor.whatsapp && (
        <a
          href={professorWhatsappUrl(professor.whatsapp, text)}
          target="_blank"
          rel="noreferrer noopener"
          className={`btn border border-[#25D366]/50 text-[#128C7E] hover:bg-[#25D366]/10 ${size}`}
          aria-label={`Conversar no WhatsApp com ${who}`}
        >
          <WhatsAppIcon /> WhatsApp
        </a>
      )}
      {professor.emails.length > 0 && (
        <a
          href={professorMailtoUrl(professor.emails, disciplineName ?? 'Contato', text)}
          className={`btn border border-line text-brand hover:bg-teal-100/60 ${size}`}
          aria-label={`Enviar e-mail para ${who}`}
        >
          <Mail size={16} aria-hidden /> E-mail
        </a>
      )}
    </span>
  )
}

/** Contato de um professor pelo id (disciplina, aula): busca na lista já carregada. */
export function ProfessorContactById({ id, disciplineName, compact }: { id: string | null; disciplineName?: string | null; compact?: boolean }) {
  const professors = useProfessors()
  const p = id ? professors.data?.find((x) => x.id === id) : undefined
  if (!p) return null
  return <ProfessorContactButtons professor={p} disciplineName={disciplineName} compact={compact} />
}
