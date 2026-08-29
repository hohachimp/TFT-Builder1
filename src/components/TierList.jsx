import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { fetchTierlistForSet } from '../lib/tierlist'

function formatDate(iso) {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return null
  }
}

export default function TierList({ setNumber }) {
  const [status, setStatus] = useState('loading')
  const [entry, setEntry] = useState(null)

  useEffect(() => {
    let active = true
    setStatus('loading')

    fetchTierlistForSet(setNumber).then((result) => {
      if (!active) return
      setEntry(result)
      setStatus(result ? 'ready' : 'empty')
    })

    return () => {
      active = false
    }
  }, [setNumber])

  if (status === 'loading') {
    return <p className="text-sm text-slate-400">Loading curated builds...</p>
  }

  if (status === 'empty' || !entry?.comps?.length) {
    return (
      <div className="rounded-md border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
        No curated builds are available for Set {setNumber} yet. Check back after the next weekly
        refresh.
      </div>
    )
  }

  const updatedLabel = formatDate(entry.generatedAt)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        {entry.patch ? (
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1">
            Patch {entry.patch}
          </span>
        ) : null}
        {updatedLabel ? (
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1">
            Updated {updatedLabel}
          </span>
        ) : null}
      </div>

      <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
        {entry.comps.map((comp) => (
          <div className="rounded-md border border-white/10 bg-white/[0.03] p-3" key={comp.id || comp.name}>
            <div className="mb-1 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-cyan-200" />
              <h3 className="text-sm font-bold text-white">{comp.name}</h3>
            </div>
            {comp.coreTraits?.length ? (
              <p className="text-[11px] text-slate-400">Core: {comp.coreTraits.join(' / ')}</p>
            ) : null}
            {comp.carries?.length ? (
              <p className="text-[11px] text-slate-400">Carries: {comp.carries.join(', ')}</p>
            ) : null}
            {comp.playstyle ? (
              <p className="mt-1 text-[11px] text-slate-300">{comp.playstyle}</p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
