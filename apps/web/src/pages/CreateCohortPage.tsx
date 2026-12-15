import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'

/** Cadastro self-service de turma (spec 0023): pedido → código no e-mail → aprovação do dono da plataforma. */

interface SignupOptions {
  enabled: boolean
  baseDomain: string
}

const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')

const parseGroups = (s: string) =>
  s
    .split(/[\s,;]+/)
    .map((g) => g.trim().toUpperCase())
    .filter(Boolean)

export function CreateCohortPage() {
  const options = useQuery({
    queryKey: ['signup-options'],
    queryFn: () => api.get<SignupOptions>('/platform/signup/options'),
    retry: false,
  })
  const [step, setStep] = useState<'form' | 'code' | 'done'>('form')
  const [requestId, setRequestId] = useState('')
  const [demoCode, setDemoCode] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [cohortName, setCohortName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const effectiveSlug = slugTouched ? slug : slugify(cohortName)
  const baseDomain = options.data?.baseDomain ?? 'memorymed.cloud'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const res = await api.post<{ id: string; demoCode?: string }>('/platform/signup/start', {
        name: form.get('name'),
        email,
        institution: form.get('institution'),
        course: form.get('course'),
        cohortName,
        slug: effectiveSlug,
        termLabel: form.get('termLabel'),
        termStartsOn: form.get('termStartsOn'),
        groups: parseGroups(String(form.get('groups') ?? '')),
      })
      setRequestId(res.id)
      setDemoCode(res.demoCode ?? null)
      setStep('code')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o pedido.')
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/platform/signup/verify', { id: requestId, code: new FormData(e.currentTarget).get('code') })
      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-dvh bg-page">
      <header className="bg-emerald-900 text-ivory shadow">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <p className="font-display text-lg font-bold text-gold-300">MemoryMed</p>
          <a href="/" className="ml-auto inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-ivory/90 hover:bg-emerald-800">
            Entrar
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="text-2xl">Criar a sua turma</h1>
        {options.isLoading ? (
          <p className="mt-4 text-ink-muted">Carregando…</p>
        ) : !options.data?.enabled ? (
          <p className="mt-4 text-ink">O cadastro de turmas não está aberto neste endereço.</p>
        ) : step === 'done' ? (
          <div className="card mt-5 p-5">
            <p className="font-semibold text-brand-strong">Pedido enviado</p>
            <p className="mt-1 text-ink">
              Recebemos o pedido da turma <strong>{cohortName}</strong>. Assim que for aprovado, você recebe um e-mail com o endereço{' '}
              <strong>
                {effectiveSlug}.{baseDomain}
              </strong>{' '}
              e já entra como líder.
            </p>
          </div>
        ) : step === 'code' ? (
          <form onSubmit={verify} className="card mt-5 p-5">
            <p className="text-ink">
              Enviamos um código de 6 dígitos para <strong>{email}</strong>. Ele vale por 10 minutos.
            </p>
            {demoCode && (
              <p className="mt-2 rounded-lg bg-gold-100 p-3 text-sm">
                Ambiente de testes: o código é <strong className="tracking-widest">{demoCode}</strong>
              </p>
            )}
            <label htmlFor="code" className="label mt-4">Código</label>
            <input id="code" name="code" inputMode="numeric" pattern="\d{6}" required autoComplete="one-time-code" className="field text-lg tracking-widest" />
            {error && (
              <p role="alert" className="mt-2 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              {busy ? 'Confirmando…' : 'Confirmar e enviar pedido'}
            </button>
            <button type="button" onClick={() => setStep('form')} className="btn-ghost mt-2 w-full">
              Voltar e corrigir
            </button>
          </form>
        ) : (
          <form onSubmit={submit} className="card mt-5 grid gap-3 p-5">
            <p className="text-ink">
              Para líderes de turma. Use o seu e-mail institucional: é o domínio dele que define quem pode entrar na turma. O pedido passa por aprovação antes de
              a turma abrir.
            </p>
            <div>
              <label htmlFor="name" className="label">Seu nome</label>
              <input id="name" name="name" required maxLength={120} className="field" autoComplete="name" />
            </div>
            <div>
              <label htmlFor="email" className="label">E-mail institucional</label>
              <input id="email" type="email" required maxLength={200} className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label htmlFor="institution" className="label">Instituição</label>
              <input id="institution" name="institution" required maxLength={160} className="field" />
            </div>
            <div>
              <label htmlFor="course" className="label">Curso</label>
              <input id="course" name="course" required maxLength={80} defaultValue="Medicina" className="field" />
            </div>
            <div>
              <label htmlFor="cohortName" className="label">Nome da turma</label>
              <input id="cohortName" required maxLength={120} placeholder="Medicina 2027/1" className="field" value={cohortName} onChange={(e) => setCohortName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="slug" className="label">Endereço da turma</label>
              <div className="flex items-center gap-1">
                <input
                  id="slug"
                  required
                  maxLength={40}
                  pattern="[a-z0-9]([a-z0-9\-]{0,38}[a-z0-9])?"
                  className="field"
                  value={effectiveSlug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setSlug(e.target.value.toLowerCase())
                  }}
                />
                <span className="shrink-0 text-sm text-ink-muted">.{baseDomain}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="termLabel" className="label">Período atual</label>
                <input id="termLabel" name="termLabel" required pattern="\d{4}/[12]" placeholder="2027/1" className="field" />
              </div>
              <div>
                <label htmlFor="termStartsOn" className="label">Início das aulas</label>
                <input id="termStartsOn" name="termStartsOn" type="date" required className="field" />
              </div>
            </div>
            <div>
              <label htmlFor="groups" className="label">Turmas e subturmas</label>
              <input id="groups" name="groups" required placeholder="A, B, A1, A2, B1, B2" className="field" aria-describedby="groups-help" />
              <p id="groups-help" className="mt-1 text-sm text-ink-muted">
                Separe por vírgula. Subturma começa com o código da turma (A1 fica dentro de A). Disciplinas, grade e alunos você cadastra depois, já dentro do site.
              </p>
            </div>
            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Enviando…' : 'Receber código no e-mail'}
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
