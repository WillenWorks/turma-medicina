import { useQuery } from '@tanstack/react-query'
import { api } from './api'

/** Turma do endereço (spec 0022): nome, frase e domínio do e-mail vêm do servidor. */
export interface AuthOptions {
  demoLogin: boolean
  cohort: { name: string; tagline: string; emailDomain: string | null } | null
}

/** Enquanto o servidor não responde (ou sem internet), vale o da turma 1. */
export const FALLBACK_COHORT = {
  name: 'Medicina 2026–2032',
  tagline: 'Agenda, turmas e materiais da turma Unifacvest.',
  emailDomain: 'unifacvest.edu.br' as string | null,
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
  }
}
