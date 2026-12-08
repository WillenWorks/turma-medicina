import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { DEFAULT_PREFERENCES, TEXT_SIZE_PERCENT, type MeResponse, type Preferences, type TextSize, type Theme } from '@turma/shared'
import { ME_KEY, useMe } from '../auth/useMe'
import { api } from './api'

/** Mesma chave lida pelo script do index.html (aplica a aparência antes do React, sem "piscar"). */
export const APPEARANCE_KEY = 'turma:aparencia'

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function isDark(theme: Theme, systemDark: boolean): boolean {
  return theme === 'escuro' || (theme === 'auto' && systemDark)
}

export function applyAppearance(theme: Theme, textSize: TextSize): void {
  const root = document.documentElement
  root.classList.toggle('dark', isDark(theme, darkQuery().matches))
  root.style.fontSize = `${TEXT_SIZE_PERCENT[textSize]}%`
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ theme, textSize }))
  } catch {
    // Modo privado sem localStorage: a aparência ainda vale nesta visita.
  }
}

/** Preferências da conta + gravação otimista (a tela muda na hora; se a API falhar, volta). */
export function usePreferences() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const prefs = me?.user.preferences ?? DEFAULT_PREFERENCES

  const save = useMutation({
    mutationFn: (patch: Partial<Preferences>) => api.post<{ preferences: Preferences }>('/me/preferences', patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ME_KEY })
      const previous = qc.getQueryData<MeResponse | null>(ME_KEY)
      if (previous) {
        qc.setQueryData<MeResponse>(ME_KEY, { ...previous, user: { ...previous.user, preferences: { ...previous.user.preferences, ...patch } } })
      }
      return { previous }
    },
    onError: (_err, _patch, ctx) => {
      if (ctx?.previous) qc.setQueryData(ME_KEY, ctx.previous)
    },
    onSuccess: (res, patch) => {
      qc.setQueryData<MeResponse | null>(ME_KEY, (old) => (old ? { ...old, user: { ...old.user, preferences: res.preferences } } : old))
      // Revisões sugeridas dependem das etapas escolhidas (spec 0016).
      if (patch.study) void qc.invalidateQueries({ queryKey: ['reviews'] })
    },
  })

  return { prefs, save, loaded: Boolean(me) }
}

/** Mantém o <html> em dia com a preferência (inclusive quando o sistema troca de claro para escuro). */
export function useAppearanceSync() {
  const { prefs, loaded } = usePreferences()
  useEffect(() => {
    // Sem login, vale o que o script do index.html aplicou (última aparência usada neste aparelho).
    if (!loaded) return
    applyAppearance(prefs.theme, prefs.textSize)
    if (prefs.theme !== 'auto') return
    const media = darkQuery()
    const onChange = () => applyAppearance(prefs.theme, prefs.textSize)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [loaded, prefs.theme, prefs.textSize])
}
