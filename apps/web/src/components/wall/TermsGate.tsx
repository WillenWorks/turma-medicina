import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import { WALLS_KEY } from '../../lib/wall'
import { FormError } from '../Dialog'

/** Aceite do termo antes do primeiro uso do mural (nova versão = novo aceite). */
export function TermsGate({ version }: { version: string }) {
  const qc = useQueryClient()
  const [checked, setChecked] = useState(false)
  const accept = useMutation({
    mutationFn: () => api.post('/walls/accept-terms', { version }),
    onSuccess: () => qc.invalidateQueries({ queryKey: WALLS_KEY }),
  })

  return (
    <section className="card max-w-xl p-5">
      <h2 className="flex items-center gap-2 text-2xl">
        <ShieldCheck size={24} className="text-gold-700" aria-hidden /> Antes de usar o mural
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem]">
        <li>
          <strong>Nada que identifique paciente</strong> — nome, iniciais com leito, foto, prontuário, exames. Casos clínicos só anonimizados.
        </li>
        <li>
          <strong>O que você posta é responsabilidade sua.</strong> Cada mural é lido pelos membros dele; a liderança só vê o que for denunciado.
        </li>
        <li>Postagens não são criptografadas de ponta a ponta. O que for apagado é excluído de vez em 30 dias.</li>
      </ul>
      <p className="mt-3 text-sm">
        Leia o texto completo:{' '}
        <a href="/privacidade" target="_blank" rel="noreferrer" className="font-semibold text-brand underline">
          termo de uso e aviso de privacidade (beta)
        </a>
        .
      </p>
      <label className="mt-4 flex min-h-11 items-start gap-3">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 size-5 accent-emerald-700" />
        <span>Li e concordo com o termo de uso e o aviso de privacidade.</span>
      </label>
      <button type="button" disabled={!checked || accept.isPending} onClick={() => accept.mutate()} className="btn-primary mt-4">
        Concordo e quero usar o mural
      </button>
      <FormError error={accept.error} />
    </section>
  )
}
