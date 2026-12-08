import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { PushConfigResponse, PushDeviceResponse } from '@turma/shared'
import { api } from './api'
import { isIos, isStandalone } from './pwa'

/** Id do aparelho (na API) inscrito neste navegador: marca "este aparelho" na lista. */
const DEVICE_KEY = 'turma:push-aparelho'

export type PushState =
  | 'carregando'
  | 'servidor-desligado' // sem chaves VAPID no servidor
  | 'sem-suporte' // navegador sem push (ou site em modo desenvolvimento, sem service worker)
  | 'iphone-instalar' // iPhone: push só no app instalado (iOS 16.4+)
  | 'bloqueado' // a pessoa negou a permissão
  | 'desativado'
  | 'ativado'

export const PUSH_DEVICES_KEY = ['push', 'devices'] as const

function base64UrlToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function registration() {
  return supported() ? ((await navigator.serviceWorker.getRegistration()) ?? null) : null
}

/** Estado do push neste aparelho + ações de ativar, desativar e testar. */
export function usePushDevice() {
  const qc = useQueryClient()
  const config = useQuery({ queryKey: ['push', 'config'], queryFn: () => api.get<PushConfigResponse>('/push/config'), staleTime: Infinity })
  const devices = useQuery({ queryKey: PUSH_DEVICES_KEY, queryFn: () => api.get<PushDeviceResponse[]>('/push/devices') })
  const [state, setState] = useState<PushState>('carregando')
  const [thisDevice, setThisDevice] = useState<string | null>(() => localStorage.getItem(DEVICE_KEY))

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const next = await computeState(config.data, devices.data, thisDevice)
      if (!cancelled) setState(next)
    })()
    return () => {
      cancelled = true
    }
  }, [config.data, devices.data, thisDevice])

  async function enable() {
    const reg = await registration()
    if (!reg || !config.data?.publicKey) throw new Error('Este navegador não recebe notificações.')
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      setState(permission === 'denied' ? 'bloqueado' : 'desativado')
      return
    }
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(config.data.publicKey) }))
    const { id } = await api.post<{ id: string }>('/push/subscribe', sub.toJSON())
    localStorage.setItem(DEVICE_KEY, id)
    setThisDevice(id)
    await qc.invalidateQueries({ queryKey: PUSH_DEVICES_KEY })
  }

  async function disable() {
    const reg = await registration()
    const sub = await reg?.pushManager.getSubscription()
    if (thisDevice) await api.post('/push/devices/delete', undefined, { id: thisDevice }).catch(() => undefined)
    await sub?.unsubscribe()
    localStorage.removeItem(DEVICE_KEY)
    setThisDevice(null)
    await qc.invalidateQueries({ queryKey: PUSH_DEVICES_KEY })
  }

  return { state, devices, thisDevice, enable, disable }
}

async function computeState(config: PushConfigResponse | undefined, devices: PushDeviceResponse[] | undefined, thisDevice: string | null): Promise<PushState> {
  if (!config || !devices) return 'carregando'
  if (!config.enabled) return 'servidor-desligado'
  const ios = isIos(navigator.userAgent, navigator.maxTouchPoints)
  const standalone = isStandalone(window.matchMedia?.('(display-mode: standalone)').matches ?? false, (navigator as Navigator & { standalone?: boolean }).standalone)
  if (ios && !standalone) return 'iphone-instalar'
  const reg = await registration()
  if (!reg) return 'sem-suporte'
  if (Notification.permission === 'denied') return 'bloqueado'
  const sub = await reg.pushManager.getSubscription()
  const known = thisDevice !== null && devices.some((d) => d.id === thisDevice)
  return sub && known && Notification.permission === 'granted' ? 'ativado' : 'desativado'
}
