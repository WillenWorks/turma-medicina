import { useSyncExternalStore } from 'react'

/** iPhone/iPad. O iPad recente se apresenta como Mac, mas tem toque. */
export function isIos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1
}

/** Aberto como app instalado (tela inicial), não numa aba do navegador. */
export function isStandalone(displayStandalone: boolean, iosStandalone: boolean | undefined): boolean {
  return displayStandalone || iosStandalone === true
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface PwaState {
  /** Android/computador: o navegador ofereceu a instalação. */
  installPrompt: BeforeInstallPromptEvent | null
  installed: boolean
  /** Versão nova do site baixada, esperando a pessoa tocar em "Atualizar". */
  waitingWorker: ServiceWorker | null
}

let state: PwaState = { installPrompt: null, installed: false, waitingWorker: null }
const listeners = new Set<() => void>()
const setState = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function usePwa() {
  const s = useSyncExternalStore(subscribe, () => state)
  return {
    ...s,
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
    async install() {
      const prompt = s.installPrompt
      if (!prompt) return
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      setState({ installPrompt: null, installed: outcome === 'accepted' })
    },
  }
}

let updating = false

/** Troca para a versão nova (o service worker novo assume e a página recarrega). */
export function applyUpdate() {
  if (!state.waitingWorker) return
  updating = true
  state.waitingWorker.postMessage('SKIP_WAITING')
}

/** Chamar uma vez, antes de desenhar o site: captura a oferta de instalação e registra o service worker. */
export function setupPwa() {
  const standalone = isStandalone(
    window.matchMedia?.('(display-mode: standalone)').matches ?? false,
    (navigator as Navigator & { standalone?: boolean }).standalone,
  )
  setState({ installed: standalone })

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    setState({ installPrompt: e as BeforeInstallPromptEvent })
  })
  window.addEventListener('appinstalled', () => setState({ installed: true, installPrompt: null }))

  // Em desenvolvimento o cache só atrapalha (o Vite troca os arquivos o tempo todo).
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  // Toque numa notificação com o site aberto fora do controle do service worker: ele pede para navegar.
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ type?: string; link?: string }>) => {
    if (e.data?.type === 'navigate' && e.data.link?.startsWith('/')) window.location.assign(e.data.link)
  })

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Na primeira instalação o service worker também assume a página: só recarrega se a pessoa pediu.
    if (updating) window.location.reload()
  })

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        const check = () => {
          if (reg.waiting && navigator.serviceWorker.controller) setState({ waitingWorker: reg.waiting })
        }
        check()
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed') check()
          })
        })
        // Quem deixa o app aberto por dias também recebe a versão nova ao voltar para ele.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => undefined)
        })
      })
      .catch((err: unknown) => console.warn('service worker não registrado', err))
  })
}

/** Número de avisos não lidos no ícone do app instalado (onde o aparelho suporta). */
export function setAppBadge(count: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  if (!nav.setAppBadge || !nav.clearAppBadge) return
  ;(count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge()).catch(() => undefined)
}
