import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { HELP_TOPICS } from '../help/content'
import { searchHelp } from '../help/search'
import { localizeHelp } from '../help/localize'
import { useAuthOptions } from '../lib/cohort'

/** Central de ajuda (spec 0019): o site do ponto de vista do aluno, em tópicos, com busca sem acento. */
export function HelpPage() {
  const [query, setQuery] = useState('')
  const { cohort } = useAuthOptions()
  const topics = useMemo(() => localizeHelp(HELP_TOPICS, cohort), [cohort])
  const hits = useMemo(() => searchHelp(topics, query), [topics, query])
  const searching = query.trim().length > 0
  const hash = typeof window !== 'undefined' ? window.location.hash.slice(1) : ''

  useEffect(() => {
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <div>
      <h1 className="text-3xl md:text-4xl">Como o site funciona</h1>
      <p className="mt-2 text-ink-muted">Tudo o que o site faz, o que é automático e o que acontece com os seus dados.</p>

      <label className="relative mt-5 block">
        <span className="sr-only">Buscar na ajuda</span>
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: senha, notificação, mural…" className="field pl-10" />
      </label>

      {searching ? (
        <section aria-live="polite" className="mt-5">
          <p className="mb-3 text-sm text-ink-muted">
            {hits.length === 0 ? 'Nada encontrado. Tente outra palavra ou pergunte à liderança da turma.' : `${hits.length} ${hits.length === 1 ? 'resposta' : 'respostas'}`}
          </p>
          <div className="space-y-2">
            {hits.map((h) => (
              <HelpEntry key={h.id} id={h.id} q={h.q} a={h.a} topic={h.topicTitle} open />
            ))}
          </div>
        </section>
      ) : (
        <>
          <nav aria-label="Tópicos" className="mt-5 flex flex-wrap gap-2">
            {topics.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-brand">
                {t.title}
              </a>
            ))}
          </nav>
          {topics.map((t) => (
            <section key={t.id} id={t.id} aria-labelledby={`t-${t.id}`} className="mt-8 scroll-mt-20">
              <h2 id={`t-${t.id}`} className="mb-3 text-2xl">{t.title}</h2>
              <div className="space-y-2">
                {t.items.map((i) => (
                  <HelpEntry key={i.id} id={i.id} q={i.q} a={i.a} open={hash === i.id} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      <p className="mt-10 border-t border-line pt-4 text-sm text-ink-muted">
        Leia também o <a href="/privacidade" className="font-semibold text-brand underline">termo de uso e aviso de privacidade</a>.
      </p>
    </div>
  )
}

function HelpEntry({ id, q, a, topic, open = false }: { id: string; q: string; a: string[]; topic?: string; open?: boolean }) {
  return (
    <details id={id} open={open} className="card scroll-mt-20 p-0">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 py-2 font-semibold text-brand-strong">
        <span>
          {q}
          {topic && <span className="ml-2 text-xs font-normal text-ink-muted">{topic}</span>}
        </span>
      </summary>
      <div className="space-y-2 px-4 pb-4 text-[0.95rem] leading-relaxed">
        {a.map((p, n) => (
          <p key={n}>{p}</p>
        ))}
        <a href={`/ajuda#${id}`} className="inline-block text-xs text-ink-muted underline">
          Link desta resposta
        </a>
      </div>
    </details>
  )
}
