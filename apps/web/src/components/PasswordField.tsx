import { Check, Eye, EyeOff, X } from 'lucide-react'
import { useState } from 'react'
import { PASSWORD_MIN_LENGTH, passwordProblem, type PasswordOwner } from '@turma/shared'

/** Campo de senha com mostrar/ocultar. `autoComplete` certo é o que faz o gerenciador de senhas do celular salvar e preencher. */
export function PasswordField(props: {
  id: string
  name: string
  label: string
  autoComplete: 'current-password' | 'new-password'
  value?: string
  onChange?: (value: string) => void
  autoFocus?: boolean
  describedBy?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <>
      <label className="label" htmlFor={props.id}>{props.label}</label>
      <div className="flex items-stretch overflow-hidden rounded-lg border border-line bg-surface focus-within:border-teal-500">
        <input
          id={props.id}
          name={props.name}
          type={visible ? 'text' : 'password'}
          required
          autoComplete={props.autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={props.autoFocus}
          value={props.value}
          onChange={props.onChange ? (e) => props.onChange?.(e.target.value) : undefined}
          aria-describedby={props.describedBy}
          className="min-h-11 min-w-0 flex-1 bg-transparent px-3 outline-none"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="flex min-w-11 items-center justify-center text-ink-muted hover:text-ink"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
    </>
  )
}

/** Mesmas regras da API (`passwordProblem`), mostradas enquanto a pessoa digita. */
export function PasswordHints({ id, password, confirm, owner }: { id: string; password: string; confirm: string; owner: PasswordOwner }) {
  const longEnough = [...password].length >= PASSWORD_MIN_LENGTH
  const problem = password ? passwordProblem(password, owner) : null
  const matches = confirm.length > 0 && confirm === password
  const items: { ok: boolean; text: string }[] = [
    { ok: longEnough, text: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres (uma frase curta vale)` },
    { ok: longEnough && !problem, text: longEnough && problem ? problem : 'Nada fácil de adivinhar (nome, "medicina2026", 1234…)' },
    { ok: matches, text: 'As duas senhas iguais' },
  ]
  return (
    <ul id={id} className="mt-3 space-y-1 text-sm" aria-live="polite">
      {items.map((item) => (
        <li key={item.text.slice(0, 12)} className={`flex items-start gap-2 ${item.ok ? 'text-emerald-700 dark:text-teal-300' : 'text-ink-muted'}`}>
          {item.ok ? <Check size={16} className="mt-0.5 shrink-0" aria-hidden /> : <X size={16} className="mt-0.5 shrink-0" aria-hidden />}
          <span>
            <span className="sr-only">{item.ok ? 'Ok: ' : 'Falta: '}</span>
            {item.text}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function passwordReady(password: string, confirm: string, owner: PasswordOwner) {
  return password === confirm && passwordProblem(password, owner) === null
}
