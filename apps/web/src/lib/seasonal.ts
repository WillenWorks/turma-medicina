import { useQuery } from '@tanstack/react-query'
import { APP_TIMEZONE, localDateInZone, localToUtc, type SeasonalMessageResponse, type SiteSettingsResponse } from '@turma/shared'
import { api } from './api'

/** Datas especiais (spec 0032): tema sazonal (neve) e mensagens programadas. */
export const SITE_SETTINGS_KEY = ['site-settings'] as const

export function useSiteSettings() {
  return useQuery({
    queryKey: SITE_SETTINGS_KEY,
    queryFn: () => api.get<SiteSettingsResponse>('/site/settings'),
    staleTime: 5 * 60_000,
  })
}

export function useSeasonalMessages() {
  return useQuery({
    queryKey: ['seasonal-messages', 'current'],
    queryFn: () => api.get<SeasonalMessageResponse[]>('/seasonal-messages/current'),
    staleTime: 5 * 60_000,
    // Quem está com o site aberto no horário vê a janela sem recarregar.
    refetchInterval: 10 * 60_000,
  })
}

// ---- "Já vi esta mensagem" (cookie por aparelho, sem dado pessoal) --------------------

const COOKIE_PREFIX = 'turma_msg_'
const ONE_YEAR_S = 365 * 86_400

/** Nome curto do cookie: prefixo + 8 primeiros caracteres do id. */
export function seenCookieName(id: string): string {
  return COOKIE_PREFIX + id.replace(/-/g, '').slice(0, 8)
}

export function hasSeenMessage(id: string, cookies = document.cookie): boolean {
  const name = seenCookieName(id)
  return cookies.split(';').some((c) => c.trim().startsWith(`${name}=`))
}

export function markMessageSeen(id: string) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${seenCookieName(id)}=1; Max-Age=${ONE_YEAR_S}; Path=/; SameSite=Lax${secure}`
}

/** Primeira mensagem que este aparelho ainda não viu. */
export function firstUnseen(messages: SeasonalMessageResponse[] | undefined, cookies = document.cookie) {
  return messages?.find((m) => !hasSeenMessage(m.id, cookies)) ?? null
}

// ---- Modelos prontos (Admin → Datas especiais) --------------------------------------

export const SIGNATURE =
  'A equipe de um homem só: o psiquiatra de IA do grupo, o TI 24 horas e o cara que não gosta de falar muito, mas fala muito. (Willen)'

export interface SeasonalTemplate {
  id: 'natal' | 'ano-novo'
  label: string
  title: string
  body: string
  /** Mês-dia e hora em Brasília. */
  monthDay: string
  time: string
}

export const SEASONAL_TEMPLATES: SeasonalTemplate[] = [
  {
    id: 'natal',
    label: 'Natal',
    monthDay: '12-24',
    time: '12:00',
    title: 'Feliz Natal, turma! 🎄',
    body: [
      'Neste ano começamos uma jornada de seis anos, e ela já tem cara de família: aulas, provas, grupos, cafés e muita ajuda mútua.',
      'A medicina nasce do cuidado com o outro, e o Natal fala exatamente disso: estar presente, olhar para quem está do lado e agradecer. Aproveitem estes dias para descansar, ficar perto de quem vocês amam e recarregar as energias. O jaleco espera.',
      'Que a ceia seja farta, o coração leve e que 2027 traga muitas conquistas para todos nós.',
      'Feliz Natal! 🎁',
      SIGNATURE,
    ].join('\n\n'),
  },
  {
    id: 'ano-novo',
    label: 'Ano Novo',
    monthDay: '12-31',
    time: '12:00',
    title: 'Feliz 2027, turma! 🎆',
    body: [
      '2026 foi o ano em que viramos, oficialmente, estudantes de Medicina. Parabéns a cada um por ter chegado até aqui!',
      'Em 25 de janeiro as aulas voltam e o primeiro semestre ainda tem muito chão: Anatomia, Histologia, Embriologia, Fisiologia, Bases Celulares, PBL, Habilidades... Vale começar o ano com um plano simples e constante: um pouco de revisão todo dia rende muito mais do que virar a noite antes da prova (o "Revisar hoje" do site está aí para isso).',
      'E um lembrete carinhoso: a bomba de sódio e potássio não tira férias. São 3 Na⁺ para fora e 2 K⁺ para dentro, 24 horas por dia, gastando ATP até na virada. Se nem ela descansa, quem somos nós para esquecer como ela funciona até a volta? 😏',
      'Que 2027 venha com saúde, boas notas e algumas noites de sono (dentro do possível).',
      'Feliz Ano Novo! 🥂',
      SIGNATURE,
    ].join('\n\n'),
  },
]

/** Próxima ocorrência do modelo (este ano, ou o próximo se já passou), em ISO UTC. */
export function templatePublishAt(t: Pick<SeasonalTemplate, 'monthDay' | 'time'>, now = new Date()): string {
  const year = Number(localDateInZone(now, APP_TIMEZONE).slice(0, 4))
  const at = localToUtc(`${year}-${t.monthDay}`, t.time, APP_TIMEZONE)
  return (at.getTime() > now.getTime() ? at : localToUtc(`${year + 1}-${t.monthDay}`, t.time, APP_TIMEZONE)).toISOString()
}
