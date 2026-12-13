import { Check, Copy, HeartHandshake } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from './Dialog'

/**
 * Aviso "site em construção" + apoio via Pix. Abre sozinho uma vez por aparelho e depois só pelo
 * botão discreto (barra lateral no computador, "Mais" no celular). O QR é estático (public/apoio-pix.svg),
 * mesma chave Pix do portal Gundam, com a identificação "MemoryMed - Aquele Cafezinho"; o "copia e cola" serve para quem está no celular.
 */
export const PIX_KEY = '9ca1a9a1-885f-47c6-9911-fda7e2dfe309' // gitleaks:allow (chave Pix aleatória, pública por natureza)
export const PIX_PAYLOAD =
  '00020101021126900014br.gov.bcb.pix01369ca1a9a1-885f-47c6-9911-fda7e2dfe3090228MemoryMed - Aquele Cafezinho5204000053039865802BR5924Willen Leolatto Carneiro6009SAO PAULO62070503***6304274B'

export const SEEN_KEY = 'turma:aviso-construcao-visto'

export function hasSeenSupportNotice(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return true
  }
}

export function markSupportNoticeSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* modo privado sem armazenamento: só não lembra */
  }
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sem permissão: a pessoa ainda pode selecionar o texto */
    }
  }
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
        <code className="min-w-0 flex-1 truncate text-xs select-all">{value}</code>
        <button type="button" onClick={() => void copy()} className="btn-ghost shrink-0 px-2 text-sm" aria-label={`Copiar ${label.toLowerCase()}`}>
          {copied ? <Check size={16} className="text-brand" aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
    </div>
  )
}

export function SupportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Site em construção">
      <div className="space-y-4">
        <p>
          O site da turma ainda está sendo construído: algumas partes podem mudar, sumir ou apresentar falhas. Se algo não funcionar, avise a liderança.
        </p>
        <p>
          Ele é feito e mantido de forma independente, com servidor, domínio e e-mails pagos do próprio bolso. <strong>Qualquer apoio é bem-vindo</strong>, de
          qualquer valor, e o site continua gratuito para toda a turma.
        </p>
        <div className="flex flex-col items-center gap-2">
          <img src="/apoio-pix.svg" alt="QR Code Pix para apoiar o site" width={208} height={208} className="size-52 rounded-lg border border-line bg-white p-2" />
          <p className="text-sm text-ink-muted">Aponte a câmera do app do banco (Pix → Ler QR Code)</p>
        </div>
        <CopyRow label="Pix copia e cola" value={PIX_PAYLOAD} />
        <CopyRow label="Chave Pix" value={PIX_KEY} />
        <div className="flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            Entendi
          </button>
        </div>
      </div>
    </Dialog>
  )
}

/** Mostra o aviso na primeira visita deste aparelho; fechar marca como visto. */
export function SupportNoticeOnce() {
  const [open, setOpen] = useState(() => !hasSeenSupportNotice())
  return (
    <SupportDialog
      open={open}
      onClose={() => {
        markSupportNoticeSeen()
        setOpen(false)
      }}
    />
  )
}

/** Botão discreto para reabrir o aviso. */
export function SupportButton({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        <HeartHandshake size={16} aria-hidden /> Apoiar o site
      </button>
      <SupportDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}
