import { Download, Share, SquarePlus, X } from 'lucide-react'
import { useState } from 'react'
import { usePwa } from '../lib/pwa'
import { Dialog } from './Dialog'

const DISMISS_KEY = 'turma:instalar-dispensado'

function IosSteps({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title="Instalar no iPhone">
      <ol className="list-decimal space-y-3 pl-5">
        <li>
          Abra este site no <strong>Safari</strong>.
        </li>
        <li>
          Toque em <strong>Compartilhar</strong> <Share size={16} className="inline align-text-bottom" aria-label="(ícone de compartilhar)" /> na barra
          do Safari.
        </li>
        <li>
          Role e toque em <strong>Adicionar à Tela de Início</strong> <SquarePlus size={16} className="inline align-text-bottom" aria-hidden />.
        </li>
        <li>
          Toque em <strong>Adicionar</strong>. O brasão aparece na tela inicial como um app.
        </li>
      </ol>
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={onClose} className="btn-primary">
          Entendi
        </button>
      </div>
    </Dialog>
  )
}

/**
 * "Instalar app" (spec 0012): botão do navegador no Android/computador; passo a passo no iPhone.
 * Some quando o site já está aberto como app. `dismissible`: cartão de Hoje, que a pessoa pode fechar.
 */
export function InstallApp({ dismissible = false }: { dismissible?: boolean }) {
  const pwa = usePwa()
  const [showIos, setShowIos] = useState(false)
  const [dismissed, setDismissed] = useState(() => dismissible && localStorage.getItem(DISMISS_KEY) === '1')

  const available = !pwa.installed && (pwa.installPrompt !== null || pwa.ios)
  if (!available || dismissed) return null

  return (
    <section className="card relative flex items-center gap-3 p-4" aria-label="Instalar app">
      <img src="/icon-192.png" alt="" className="size-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Instale o app da turma</p>
        <p className="text-sm text-ink-muted">Abre direto da tela inicial e funciona sem internet para consultar.</p>
      </div>
      <button type="button" onClick={() => (pwa.ios ? setShowIos(true) : void pwa.install())} className="btn-primary shrink-0">
        <Download size={18} aria-hidden /> Instalar
      </button>
      {dismissible && (
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, '1')
            setDismissed(true)
          }}
          className="absolute top-1 right-1 rounded p-1 text-ink-muted hover:text-ink"
          aria-label="Não mostrar mais"
        >
          <X size={16} />
        </button>
      )}
      {showIos && <IosSteps onClose={() => setShowIos(false)} />}
    </section>
  )
}
