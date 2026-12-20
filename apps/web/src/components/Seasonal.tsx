import { useQueryClient } from '@tanstack/react-query'
import type { SeasonalMessageResponse } from '@turma/shared'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { firstUnseen, markMessageSeen, useSeasonalMessages, useSiteSettings } from '../lib/seasonal'
import { Dialog } from './Dialog'
import { hasSeenSupportNotice } from './SupportNotice'

/**
 * Datas especiais (spec 0032). Tudo aqui é enfeite: não recebe toque (pointer-events: none), fica abaixo do
 * cabeçalho, da barra de baixo e das janelas, é escondido de leitores de tela e some com "reduzir movimento".
 */

export function useSeasonalTheme() {
  return useSiteSettings().data?.seasonalTheme ?? 'off'
}

/** Gerador simples com semente: a neve tem sempre o mesmo desenho (sem pular a cada renderização). */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const FLAKES = (() => {
  const rand = seeded(2026)
  return Array.from({ length: 32 }, (_, i) => {
    const big = i % 6 === 0
    return {
      left: rand() * 100,
      size: big ? 10 + rand() * 5 : 3 + rand() * 4,
      duration: 11 + rand() * 12,
      delay: -rand() * 23,
      sway: 3 + rand() * 4,
      opacity: big ? 0.75 : 0.55 + rand() * 0.35,
      big,
    }
  })
})()

function Crystal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-10 -10 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="block">
      {[0, 60, 120].map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <path d="M0 -9V9M0 -6l-2.5 -2.5M0 -6l2.5 -2.5M0 6l-2.5 2.5M0 6l2.5 2.5" />
        </g>
      ))}
    </svg>
  )
}

/** Neve caindo pela tela inteira. */
export function Snowfall() {
  return (
    <div className="snowfall" aria-hidden="true" data-testid="snowfall">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{ left: `${f.left}%`, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, opacity: f.opacity } as CSSProperties}
        >
          <span style={{ animationDuration: `${f.sway}s` }}>
            {f.big ? <Crystal size={f.size} /> : <span className="snow-dot" style={{ width: f.size, height: f.size }} />}
          </span>
        </span>
      ))}
    </div>
  )
}

/**
 * Neve acumulada em cima de qualquer logo: embrulha o elemento e desenha um "montinho" de neve na borda de cima,
 * proporcional à largura dele. Sem o tema ligado, devolve o elemento como está.
 */
export function SnowCap({ children, on }: { children: ReactNode; on: boolean }) {
  if (!on) return <>{children}</>
  return (
    <span className="relative inline-block shrink-0">
      {children}
      <svg className="snow-cap" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M3 17C2 10 9 7 15 9C19 3 29 2 35 6C41 1 53 0 59 5C65 1 77 2 82 8C90 6 98 9 97 17C96 20 93 19 91 19C90 24 86 25 85 20C78 21 71 19 65 20C64 25.5 59 25.5 58 20C50 21 43 19 37 20C36 23 32 23 31 20C24 21 17 19 11 20C7 21 3 20 3 17Z"
          fill="var(--snow-cap)"
        />
        <path d="M8 17C20 15 34 17 48 16C62 15 78 17 92 16" stroke="var(--snow-cap-shade)" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  )
}

/**
 * Mensagem de data especial: abre uma vez por aparelho (cookie) depois que sai como aviso.
 * Espera o aviso "site em construção" de primeira visita para não abrir duas janelas juntas.
 */
export function SeasonalMessageOnce() {
  const q = useSeasonalMessages()
  const qc = useQueryClient()
  const [, rerender] = useState(0)
  const msg = hasSeenSupportNotice() ? firstUnseen(q.data) : null
  if (!msg) return null
  return (
    <SeasonalMessageDialog
      message={msg}
      open
      onClose={() => {
        markMessageSeen(msg.id)
        rerender((n) => n + 1)
        void qc.invalidateQueries({ queryKey: ['notifications'] })
      }}
    />
  )
}

export function SeasonalMessageDialog({ message, open, onClose }: { message: Pick<SeasonalMessageResponse, 'title' | 'body'>; open: boolean; onClose: () => void }) {
  const paragraphs = message.body.split(/\n{2,}/)
  const signature = paragraphs.length > 1 ? paragraphs.pop() : undefined
  return (
    <Dialog open={open} onClose={onClose} title={message.title}>
      <div className="space-y-3 leading-relaxed">
        {paragraphs.map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
        {signature && <p className="border-t border-line pt-3 text-sm whitespace-pre-line text-ink-muted italic">{signature}</p>}
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onClose} className="btn-primary">
            Valeu!
          </button>
        </div>
      </div>
    </Dialog>
  )
}
