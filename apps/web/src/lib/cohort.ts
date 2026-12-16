import { useQuery } from '@tanstack/react-query'
import { api } from './api'

/** Turma do endereço (spec 0022): nome, frase e domínio do e-mail vêm do servidor. */
export interface AuthOptions {
  demoLogin: boolean
  cohort: CohortInfo | null
}

/** Marca da turma (spec 0026): brasão padrão (só a turma 1), logo enviado ou, sem logo, o selo MemoryMed. */
export interface CohortInfo {
  name: string
  tagline: string
  emailDomain: string | null
  color?: string | null
  crest?: 'logo' | 'default' | 'initials'
  initials?: string
  logoUrl?: string | null
  /** Turma padrão do endereço (no t1, a única): mantém os textos originais. */
  isDefault?: boolean
}

/** Enquanto o servidor não responde (ou sem internet), vale o da turma 1. */
export const FALLBACK_COHORT: CohortInfo = {
  name: 'Medicina 2026–2032',
  tagline: 'Agenda, turmas e materiais da turma Unifacvest.',
  emailDomain: 'unifacvest.edu.br',
  color: null,
  crest: 'default',
  initials: 'M',
  logoUrl: null,
  isDefault: true,
}

export function useAuthOptions() {
  const q = useQuery({
    queryKey: ['auth-options'],
    queryFn: () => api.get<AuthOptions>('/auth/options'),
    staleTime: Infinity,
    retry: false,
  })
  return {
    demoLogin: q.data?.demoLogin === true,
    cohort: q.data?.cohort ?? FALLBACK_COHORT,
    /** false só enquanto a primeira resposta não chegou (evita piscar o brasão da turma 1 em outra turma). */
    ready: !q.isPending,
  }
}
