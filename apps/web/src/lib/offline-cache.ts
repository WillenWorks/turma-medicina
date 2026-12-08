import { dehydrate, hydrate, type DehydratedState, type QueryClient, type QueryKey } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

/** Cópia dos dados de consulta no aparelho, para abrir o site sem internet (spec 0012). */
const STORAGE_KEY = 'turma:dados-offline'
const SNAPSHOT_VERSION = 1
export const OFFLINE_MAX_AGE_MS = 7 * 24 * 60 * 60_000
const SAVE_DELAY_MS = 1000

/** Consultas da própria pessoa que valem a pena ter sem rede. Admin, busca, histórico e comentários ficam de fora. */
const PERSISTED = new Set(['me', 'agenda', 'agenda-lista', 'tasks', 'disciplines', 'discipline', 'groups', 'notifications', 'session', 'reviews'])

export function shouldPersistQuery(key: QueryKey): boolean {
  return typeof key[0] === 'string' && PERSISTED.has(key[0])
}

interface Snapshot {
  version: number
  savedAt: number
  userId?: string
  state?: DehydratedState
}

export function isFreshSnapshot(s: Pick<Snapshot, 'version' | 'savedAt'> | null, now: number): boolean {
  return s !== null && s.version === SNAPSHOT_VERSION && now - s.savedAt <= OFFLINE_MAX_AGE_MS
}

const userIdOf = (qc: QueryClient) => (qc.getQueryData<{ user?: { id?: string } } | null>(['me']))?.user?.id

/**
 * Restaura a cópia guardada (antes de desenhar o site) e passa a salvar as mudanças.
 * Sem conta logada, nada fica guardado; se outra pessoa entra no mesmo aparelho, os dados da anterior são descartados.
 */
export function setupOfflineCache(qc: QueryClient) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const snap = raw ? (JSON.parse(raw) as Snapshot) : null
    if (snap?.state && isFreshSnapshot(snap, Date.now())) {
      hydrate(qc, snap.state)
      // A cópia mostra o site na hora, mas a sessão é sempre conferida ao abrir: pode ter sido encerrada
      // em outro aparelho (troca de senha, "Desconectar outros aparelhos").
      void qc.invalidateQueries({ queryKey: ['me'], refetchType: 'none' })
    } else if (raw) localStorage.removeItem(STORAGE_KEY)
  } catch {
    localStorage.removeItem(STORAGE_KEY)
  }

  let lastUser = userIdOf(qc)
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    timer = undefined
    const userId = userIdOf(qc)
    if (!userId) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }
    const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === 'success' && shouldPersistQuery(q.queryKey) })
    const snap: Snapshot = { version: SNAPSHOT_VERSION, savedAt: Date.now(), userId, state }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap))
    } catch (err) {
      // Armazenamento cheio: segue sem cópia offline.
      console.warn('não deu para guardar os dados offline', err)
    }
  }

  qc.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return
    const userId = userIdOf(qc)
    if (lastUser && userId && userId !== lastUser) qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    lastUser = userId
    if (!timer) timer = setTimeout(save, SAVE_DELAY_MS)
  })
  window.addEventListener('pagehide', () => {
    if (timer) {
      clearTimeout(timer)
      save()
    }
  })
}

/** Ao sair da conta: apaga a cópia e os dados em memória (fica só o "não logado"). */
export function clearOfflineData(qc: QueryClient) {
  localStorage.removeItem(STORAGE_KEY)
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine)
}
