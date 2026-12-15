import type { CohortInfo } from '../lib/cohort'
import type { HelpTopic } from './content'

/**
 * Textos da ajuda por turma (spec 0027): o conteúdo foi escrito para a turma 1 (Unifacvest). Nas outras turmas,
 * troca o domínio do e-mail e o nome da faculdade. A turma padrão vê o texto original.
 */
export function localizeHelp(topics: HelpTopic[], cohort: Pick<CohortInfo, 'emailDomain' | 'isDefault'>): HelpTopic[] {
  if (cohort.isDefault !== false) return topics
  const domain = cohort.emailDomain ? `@${cohort.emailDomain}` : 'da sua instituição'
  const fix = (s: string) =>
    s
      .replace(/\(@unifacvest\.edu\.br\)/g, cohort.emailDomain ? `(${domain})` : '')
      .replace(/@unifacvest\.edu\.br/g, domain)
      .replace(/"unifacvest"/g, 'o nome da faculdade')
      .replace(/Unifacvest/g, 'da instituição')
      .replace(/servidor próprio da turma/g, 'servidor da plataforma MemoryMed')
      .replace(/O administrador do site, Willen Leolatto\./g, 'A sua turma, representada pela administração da turma no site; o MemoryMed só opera a plataforma.')
      .replace(/o administrador do site/g, 'a administração da turma')
      .replace(/\s+\)/g, ')')
      .replace(/ {2,}/g, ' ')
  return topics.map((t) => ({ ...t, title: fix(t.title), items: t.items.map((i) => ({ ...i, q: fix(i.q), a: i.a.map(fix) })) }))
}
