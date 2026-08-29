import { Crown, X } from 'lucide-react'
import { usePremium } from '../hooks/usePremium'

export default function PremiumModal({ onClose }) {
  const { isPremium, setPremiumDevStub } = usePremium()

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-lg border border-white/10 bg-slate-950 p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-300" />
            <h2 className="text-base font-bold text-white">Go Premium</h2>
          </div>
          <button
            aria-label="Close"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onClose}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-sm text-slate-300">
          Premium removes ads and will unlock future account-based perks as they&apos;re added.
        </p>

        <p className="mb-3 rounded-md border border-amber-300/20 bg-amber-300/5 p-2 text-[11px] text-amber-100">
          Test mode — this toggle flips local premium status for development only. No real payment
          is processed.
        </p>

        <button
          className="w-full rounded-md border border-cyan-400/50 bg-cyan-400/15 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/25"
          onClick={() => setPremiumDevStub(!isPremium)}
          type="button"
        >
          {isPremium ? 'Disable test premium' : 'Enable test premium'}
        </button>
      </div>
    </div>
  )
}
