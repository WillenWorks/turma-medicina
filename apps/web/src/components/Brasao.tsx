import { apiUrl } from '../lib/api'
import { useAuthOptions } from '../lib/cohort'

/** Brasão da turma (spec 0026): o padrão da turma 1, o logo enviado pela turma ou as iniciais na cor dela. */
export function Brasao({ size = 40, className = '' }: { size?: number; className?: string }) {
  const { cohort, ready } = useAuthOptions()
  const height = Math.round(size * 1.18)
  if (!ready) return <span aria-hidden="true" style={{ width: size, height }} className={`inline-block ${className}`} />
  if (cohort.crest === 'logo' && cohort.logoUrl) {
    return (
      <img
        src={apiUrl(cohort.logoUrl).toString()}
        width={size}
        height={height}
        alt={`Brasão ${cohort.name}`}
        className={`object-contain ${className}`}
      />
    )
  }
  if (cohort.crest === 'initials') {
    const text = cohort.initials || '?'
    return (
      <span
        role="img"
        aria-label={`Brasão ${cohort.name}`}
        style={{ width: size, height: size, fontSize: size * (text.length > 2 ? 0.32 : 0.4) }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-gold-500 bg-emerald-800 font-display font-bold text-gold-300 ${className}`}
      >
        {text}
      </span>
    )
  }
  const src = size > 120 ? '/brasao-320.png' : size > 48 ? '/brasao-192.png' : '/brasao-64.png'
  return <img src={src} width={size} height={height} alt="Brasão Medicina Unifacvest 2026–2032" className={className} />
}
