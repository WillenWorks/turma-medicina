export function Brasao({ size = 40, className = '' }: { size?: number; className?: string }) {
  const src = size > 120 ? '/brasao-320.png' : size > 48 ? '/brasao-192.png' : '/brasao-64.png'
  return <img src={src} width={size} height={Math.round(size * 1.18)} alt="Brasão Medicina Unifacvest 2026–2032" className={className} />
}
