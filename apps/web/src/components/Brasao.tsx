import { apiUrl } from '../lib/api'
import { memorymedSeal, useDarkMode } from '../lib/brand'
import { useAuthOptions } from '../lib/cohort'

/**
 * Brasão da turma (spec 0026): o padrão da turma 1, o logo enviado pela turma ou, sem logo, o selo MemoryMed
 * no modo do site (claro ou escuro).
 */
export function Brasao({ size = 40, className = '' }: { size?: number; className?: string }) {
  const { cohort, ready } = useAuthOptions()
  const dark = useDarkMode()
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
    return (
      <img
        src={memorymedSeal(dark, size > 48 ? 192 : 64)}
        width={size}
        height={size}
        alt={`Brasão ${cohort.name}`}
        className={`shrink-0 object-contain ${className}`}
      />
    )
  }
  const src = size > 120 ? '/brasao-320.png' : size > 48 ? '/brasao-192.png' : '/brasao-64.png'
  return <img src={src} width={size} height={height} alt="Brasão Medicina Unifacvest 2026–2032" className={className} />
}
