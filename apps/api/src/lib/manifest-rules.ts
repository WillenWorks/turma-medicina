import type { CohortPolicy } from './cohort-policy'

/**
 * Manifesto do app instalado por turma (spec 0027): nome da turma e ícone MemoryMed (selo escuro: asas em M, bastão de
 * Asclépio e livro; spec 0032). A turma padrão mantém o nome e o brasão originais.
 */
export function buildManifest(policy: Pick<CohortPolicy, 'isDefault' | 'displayName' | 'color'> | null) {
  const original = !policy || policy.isDefault
  const name = original ? 'Medicina 2026–2032' : policy.displayName
  const icon = (prefix: string) => [
    { src: `/${prefix}192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `/${prefix}512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `/${prefix}maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: `/${prefix}maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ]
  const icons = original ? icon('icon-') : icon('memorymed-')
  const color = (!original && policy.color) || '#0B3B30'
  return {
    id: '/',
    name,
    short_name: original ? 'Medicina' : name.length <= 15 ? name : 'MemoryMed',
    description: original ? 'Agenda, tarefas e materiais da turma de Medicina 2026–2032' : `${name}: agenda, tarefas e materiais`,
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: color,
    theme_color: color,
    icons,
    shortcuts: [
      { name: 'Agenda', url: '/agenda', icons: [{ src: icons[0]!.src, sizes: '192x192' }] },
      { name: 'Tarefas', url: '/tarefas', icons: [{ src: icons[0]!.src, sizes: '192x192' }] },
    ],
  }
}
