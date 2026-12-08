import { useState } from 'react'

/**
 * Escolha de aviso ao publicar/editar. O padrão só sugere (spec 0007): ao criar, avisa; ao editar, avisa se a data mudou.
 * Depois que a pessoa mexe numa caixa, vale a escolha dela.
 */
export function useNotifyChoice(suggestNotify: boolean, suggestEmail: boolean) {
  const [notifyChoice, setNotify] = useState<boolean | null>(null)
  const [emailChoice, setEmail] = useState<boolean | null>(null)
  const notify = notifyChoice ?? suggestNotify
  const email = notify && (emailChoice ?? suggestEmail)
  return { notify, email, setNotify, setEmail }
}

type Choice = ReturnType<typeof useNotifyChoice>

export function NotifyOptions({ choice, editing, dateChanged, dateLabel = 'data' }: { choice: Choice; editing: boolean; dateChanged: boolean; dateLabel?: 'data' | 'prazo' }) {
  const hint = !editing
    ? 'A turma escolhida e a liderança recebem no site.'
    : dateChanged
      ? `${dateLabel === 'prazo' ? 'O prazo' : 'A data'} mudou — recomendamos avisar a turma.`
      : 'Só uma correção de texto? Pode salvar sem avisar.'

  return (
    <fieldset className="rounded-lg border border-line px-3 py-1">
      <legend className="px-1 text-xs font-bold tracking-wide text-ink-muted uppercase">Avisos</legend>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={choice.notify} onChange={(e) => choice.setNotify(e.target.checked)} className="size-5 accent-emerald-700" />
        {editing ? 'Avisar a turma sobre a alteração' : 'Avisar a turma'} (no site)
      </label>
      <label className={`flex min-h-11 items-center gap-2 text-sm font-semibold ${choice.notify ? '' : 'text-ink-muted opacity-60'}`}>
        <input
          type="checkbox"
          checked={choice.email}
          disabled={!choice.notify}
          onChange={(e) => choice.setEmail(e.target.checked)}
          className="size-5 accent-emerald-700"
        />
        Enviar também por e-mail (quem não desligou)
      </label>
      <p className="pb-2 text-xs text-ink-muted">{hint}</p>
    </fieldset>
  )
}
