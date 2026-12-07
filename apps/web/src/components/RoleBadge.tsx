import type { ReactElement } from 'react'
import type { Role } from '@turma/shared'

// Ícones desenhados para a turma, no espírito do brasão (louros, estrela, bastão de Asclépio).

/** Um ramo de louro subindo pela lateral, de baixo (perto do centro) até o alto. */
function leaves(side: 'left' | 'right', count: number) {
  const items = []
  const dir = side === 'left' ? -1 : 1
  // Caule: arco de baixo para cima.
  items.push(
    <path
      key={`${side}-stem`}
      d={side === 'left' ? 'M11 21.5C5.5 19.5 3.2 14.5 4.2 8.5' : 'M13 21.5C18.5 19.5 20.8 14.5 19.8 8.5'}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
    />,
  )
  for (let i = 0; i < count; i++) {
    // De 100° (embaixo) até 205° (alto) do lado esquerdo; espelhado à direita.
    const deg = 100 + i * (105 / (count - 1))
    const angle = (deg * Math.PI) / 180
    const x = 12 + dir * -8.2 * Math.cos(angle)
    const y = 13 + 8.2 * Math.sin(angle) * (deg > 180 ? 1.15 : 1)
    // Folha apontando para fora e para cima, como num louro de verdade.
    const rotate = dir * (deg - 60)
    items.push(<ellipse key={`${side}-${i}`} cx={x} cy={y} rx="1.25" ry="2.6" transform={`rotate(${rotate} ${x} ${y})`} />)
  }
  return items
}

const STAR = 'M12 6.6l1.45 2.95 3.25.47-2.35 2.3.55 3.24L12 14.03l-2.9 1.53.55-3.24-2.35-2.3 3.25-.47z'

function LaurelIcon({ half = false }: { half?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden fill="currentColor">
      {leaves('left', 5)}
      {!half && leaves('right', 5)}
      <path d={STAR} />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
      <path d="M12 2.2l7.6 2.9v6c0 5-3.3 8.9-7.6 10.8-4.3-1.9-7.6-5.8-7.6-10.8v-6z" fill="currentColor" opacity="0.25" />
      <path d="M12 2.2l7.6 2.9v6c0 5-3.3 8.9-7.6 10.8-4.3-1.9-7.6-5.8-7.6-10.8v-6z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <line x1="12" y1="6" x2="12" y2="18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M9.6 8.4c1.6-.9 3.8-.4 3.8.9s-2.8 1.3-2.8 2.6 2.6 1.4 2.6 2.6-1.8 1.6-3 .9" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

const STYLES: Record<Exclude<Role, 'aluno'>, { label: string; className: string; icon: ReactElement }> = {
  admin: {
    label: 'Admin',
    className: 'bg-emerald-900 text-gold-300 ring-1 ring-gold-500/60',
    icon: <ShieldIcon />,
  },
  lider: {
    label: 'Líder',
    className: 'bg-gradient-to-r from-gold-500 to-gold-300 text-emerald-950 ring-1 ring-gold-700/40',
    icon: <LaurelIcon />,
  },
  vice_lider: {
    label: 'Vice-líder',
    className: 'bg-gold-100 text-gold-700 ring-1 ring-gold-300',
    icon: <LaurelIcon half />,
  },
}

/** Etiqueta do papel (aluno comum não ganha etiqueta). */
export function RoleBadge({ role, size = 'sm' }: { role: Role; size?: 'sm' | 'md' }) {
  if (role === 'aluno') return null
  const style = STYLES[role]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-bold tracking-wide whitespace-nowrap ${style.className} ${
        size === 'md' ? 'px-2.5 py-0.5 text-xs' : 'px-1.5 py-px text-[10px]'
      }`}
      title={style.label}
    >
      {style.icon}
      {style.label}
    </span>
  )
}
