import { usePremium } from '../hooks/usePremium'

export default function AdSlot({ className = '' }) {
  const { isPremium } = usePremium()

  if (isPremium) return null

  return (
    <div
      className={`flex min-h-16 items-center justify-center rounded-md border border-dashed border-white/15 bg-white/[0.02] text-[11px] text-slate-500 ${className}`}
    >
      Ad space — go Premium to remove
    </div>
  )
}
