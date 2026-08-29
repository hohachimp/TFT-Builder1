import { useEffect, useMemo, useState } from 'react'
import {
  Clipboard,
  Crown,
  Download,
  Filter,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import SetSelector from './components/SetSelector'
import TierList from './components/TierList'
import AdSlot from './components/AdSlot'
import PremiumModal from './components/PremiumModal'
import { usePremium } from './hooks/usePremium'

const DATA_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/en_us.json'
const BOARD_CELLS = 28
const BOARD_UNIT_LIMIT = 10
const STORAGE_KEY = 'tft-builder-comp'
const SET_STORAGE_KEY = 'tft-selected-set-number'
const FALLBACK_SET_NUMBER = 17
// Below this many champions, CommunityDragon almost certainly hasn't finished rolling out
// static data for a just-launched set yet - worth a note rather than looking broken.
const SPARSE_SET_CHAMPION_THRESHOLD = 20

const fallbackTraits = [
  { name: 'Commander', breakpoints: [1] },
  { name: 'Anima', breakpoints: [3, 6] },
  { name: 'Brawler', breakpoints: [2, 4, 6] },
  { name: 'Primordian', breakpoints: [2, 4, 6] },
  { name: 'Space Groove', breakpoints: [2, 4, 6] },
  { name: 'Shepherd', breakpoints: [2] },
  { name: 'Stargazer', breakpoints: [2, 4, 6] },
  { name: 'Fateweaver', breakpoints: [2, 4, 6] },
  { name: 'Rogue', breakpoints: [2, 4] },
  { name: 'Divine Duelist', breakpoints: [1, 2, 4, 6] },
]

const fallbackChampions = [
  { id: 'sona', name: 'Sona', cost: 1, traits: ['Commander'] },
  { id: 'reksai', name: "Rek'Sai", cost: 1, traits: ['Primordian', 'Brawler'] },
  { id: 'teemo', name: 'Teemo', cost: 1, traits: ['Space Groove', 'Shepherd'] },
  {
    id: 'twisted-fate',
    name: 'Twisted Fate',
    cost: 1,
    traits: ['Stargazer', 'Fateweaver'],
  },
  { id: 'gwen', name: 'Gwen', cost: 2, traits: ['Space Groove', 'Rogue'] },
  { id: 'jinx', name: 'Jinx', cost: 2, traits: ['Anima'] },
  { id: 'aurora', name: 'Aurora', cost: 3, traits: ['Anima'] },
  { id: 'illaoi', name: 'Illaoi', cost: 3, traits: ['Anima'] },
  { id: 'briar', name: 'Briar', cost: 1, traits: ['Anima'] },
  { id: 'fiora', name: 'Fiora', cost: 5, traits: ['Anima', 'Divine Duelist'] },
]

function Button({ children, className = '', variant = 'primary', ...props }) {
  const variants = {
    primary:
      'border-cyan-400/50 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25',
    quiet:
      'border-white/10 bg-white/5 text-slate-200 hover:border-white/20 hover:bg-white/10',
    danger:
      'border-rose-400/40 bg-rose-500/10 text-rose-100 hover:bg-rose-500/20',
  }

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      type="button"
      {...props}
    >
      {children}
    </button>
  )
}

function Card({ children, className = '' }) {
  return (
    <section className={`rounded-lg border border-white/10 bg-slate-950/70 shadow-xl shadow-black/20 ${className}`}>
      {children}
    </section>
  )
}

function CardContent({ children, className = '' }) {
  return <div className={`p-4 ${className}`}>{children}</div>
}

function iconToUrl(icon) {
  if (!icon) return ''
  const cleaned = icon
    .replace('/lol-game-data/assets/', '')
    .replace('ASSETS/', 'assets/')
    .replace(/\.tex$/i, '.png')
    .toLowerCase()
  return `https://raw.communitydragon.org/latest/game/${cleaned}`
}

function iconCandidates(champion) {
  return [
    champion.tileIcon,
    champion.squareIcon,
    champion.icon,
    champion.ability?.icon,
  ]
    .map(iconToUrl)
    .filter(Boolean)
}

function getBreakpoints(trait) {
  if (Array.isArray(trait.breakpoints)) return trait.breakpoints
  if (Array.isArray(trait.effects)) {
    return trait.effects
      .map((effect) => Number(effect.minUnits))
      .filter(Boolean)
      .sort((a, b) => a - b)
  }
  return []
}

function getAvailableSets(raw) {
  const entries = raw?.sets ? Object.entries(raw.sets) : []
  return entries
    // CommunityDragon set objects don't carry their own `.number` field - the set
    // number only exists as the dictionary key, so fall back to that.
    .map(([key, set]) => ({ number: Number(set.number ?? key), name: set.name }))
    .filter((set) => Number.isFinite(set.number))
    .sort((a, b) => b.number - a.number)
}

function normalizeSetData(raw, setNumber) {
  const entries = raw?.sets ? Object.entries(raw.sets) : []
  const [resolvedKey, targetSet] =
    (setNumber != null && entries.find(([key]) => key === String(setNumber))) || entries.at(-1) || []

  const championList = Object.values(targetSet?.champions || {})
    .filter((champion) => champion.name && champion.traits?.length)
    .map((champion) => {
      const candidates = iconCandidates(champion)
      return {
        id: champion.apiName || champion.characterName || champion.name,
        name: champion.name,
        cost: Number(champion.cost) || 0,
        traits: champion.traits || [],
        icon: candidates[0],
        iconCandidates: candidates,
      }
    })
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name))

  const traitList = Object.values(targetSet?.traits || {})
    .filter((trait) => trait.name)
    .map((trait) => ({
      name: trait.name,
      breakpoints: getBreakpoints(trait),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  if (!championList.length || !traitList.length) {
    throw new Error(`CommunityDragon data did not include usable Set ${setNumber} data.`)
  }

  return {
    champions: championList,
    traits: traitList,
    source: 'CommunityDragon',
    setNumber: Number(targetSet?.number ?? resolvedKey ?? setNumber),
    setName: targetSet?.name,
  }
}

function uniqueUnitId(champion) {
  return `${champion.id}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function dragPayload(event, payload) {
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('application/json', JSON.stringify(payload))
}

function readDragPayload(event) {
  try {
    const raw = event.dataTransfer.getData('application/json')
    return raw ? JSON.parse(raw) : null
  } catch (error) {
    console.warn(error)
    return null
  }
}

function UnitBadge({ unit, onDragStart, onRemove }) {
  return (
    <button
      className="group flex w-full cursor-grab items-center gap-2 rounded-md border border-white/10 bg-slate-900/80 p-1.5 text-left transition hover:border-rose-300/40 hover:bg-rose-950/30 active:cursor-grabbing"
      draggable
      onDragStart={onDragStart}
      onClick={onRemove}
      type="button"
    >
      <ChampionPortrait champion={unit} className="h-9 w-9" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-white">{unit.name}</span>
        <span className="block truncate text-[10px] text-slate-400">{unit.traits.join(' / ')}</span>
      </span>
      <Trash2 className="h-3.5 w-3.5 text-slate-500 group-hover:text-rose-200" />
    </button>
  )
}

function ChampionPortrait({ champion, className = 'h-11 w-11', hex = false }) {
  const [imageIndex, setImageIndex] = useState(0)
  const candidates = champion.iconCandidates?.length
    ? champion.iconCandidates
    : [champion.icon].filter(Boolean)
  const initials = champion.name
    .split(/\s|'/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-white/10 bg-cyan-300/10 text-sm font-black text-cyan-100 ${hex ? '[clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)]' : 'rounded-md'} ${className}`}
    >
      {candidates[imageIndex] ? (
        <img
          alt=""
          className="h-full w-full object-cover"
          onError={(event) => {
            if (imageIndex < candidates.length - 1) {
              setImageIndex((current) => current + 1)
            } else {
              event.currentTarget.style.display = 'none'
            }
          }}
          src={candidates[imageIndex]}
        />
      ) : null}
      <span className={candidates[imageIndex] ? 'hidden' : ''}>{initials}</span>
    </span>
  )
}

function BoardHex({ index, unit, onDragStart, onDrop, onRemove }) {
  return (
    <button
      aria-label={unit ? `Remove ${unit.name}` : `Empty board hex ${index + 1}`}
      className={`group relative flex aspect-[1.08] w-full items-center justify-center overflow-hidden bg-slate-900/90 text-center transition [clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)] ${unit ? 'cursor-grab border-cyan-200/70 shadow-lg shadow-cyan-950/40 hover:bg-rose-950/70 active:cursor-grabbing' : 'border-cyan-200/15 hover:bg-cyan-950/50'}`}
      draggable={Boolean(unit)}
      onDragOver={(event) => event.preventDefault()}
      onDragStart={unit ? onDragStart : undefined}
      onDrop={onDrop}
      onClick={unit ? onRemove : undefined}
      type="button"
    >
      <span className="absolute inset-0 border border-cyan-100/15 [clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)]" />
      {unit ? (
        <>
          <ChampionPortrait champion={unit} className="absolute inset-0 h-full w-full" hex />
          <span className="absolute inset-x-1 bottom-2 rounded bg-black/70 px-1 py-0.5 text-[10px] font-bold leading-tight text-white sm:text-xs">
            {unit.name}
          </span>
          <span className="absolute right-3 top-2 rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
            {unit.cost}
          </span>
        </>
      ) : (
        <span className="text-xs font-semibold text-slate-600">{index + 1}</span>
      )}
    </button>
  )
}

function ChampionTile({ champion, onAdd, onDragStart }) {
  return (
    <button
      className="group relative flex aspect-square cursor-grab items-center justify-center rounded-md border border-white/10 bg-slate-900/90 p-0.5 transition hover:z-10 hover:scale-110 hover:border-cyan-300/70 active:cursor-grabbing"
      draggable
      onClick={onAdd}
      onDragStart={onDragStart}
      title={`${champion.name} - ${champion.cost} cost - ${champion.traits.join(' / ')}`}
      type="button"
    >
      <ChampionPortrait champion={champion} className="h-full w-full" />
      <span className="absolute left-0.5 top-0.5 rounded bg-slate-950/85 px-1 text-[10px] font-black text-amber-200">
        {champion.cost}
      </span>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 hidden rounded-b-md bg-black/80 px-1 py-0.5 text-[9px] font-semibold leading-tight text-white group-hover:block">
        {champion.name}
      </span>
    </button>
  )
}

function readStoredSetNumber() {
  const stored = Number(localStorage.getItem(SET_STORAGE_KEY))
  return Number.isFinite(stored) && stored > 0 ? stored : null
}

export default function App() {
  const [rawPayload, setRawPayload] = useState(null)
  const [availableSets, setAvailableSets] = useState([])
  const [selectedSetNumber, setSelectedSetNumber] = useState(readStoredSetNumber)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [costFilter, setCostFilter] = useState('all')
  const [traitFilter, setTraitFilter] = useState('all')
  const [board, setBoard] = useState(Array(BOARD_CELLS).fill(null))
  const [bench, setBench] = useState([])
  const [copied, setCopied] = useState(false)
  const [showPremiumModal, setShowPremiumModal] = useState(false)
  const { isPremium } = usePremium()

  useEffect(() => {
    let active = true

    async function loadData() {
      try {
        const response = await fetch(DATA_URL)
        if (!response.ok) throw new Error(`Data request failed: ${response.status}`)
        const data = await response.json()
        if (active) setRawPayload(data)
      } catch (error) {
        console.warn(error)
        if (active) setRawPayload(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadData()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const sets = getAvailableSets(rawPayload)
    setAvailableSets(sets)

    setSelectedSetNumber((current) => {
      if (sets.length) {
        if (current && sets.some((set) => set.number === current)) return current
        return sets[0].number
      }
      // CommunityDragon data isn't available (offline/blocked/errored) - still let the
      // rest of the app (tier list, board) work against a sane default set number.
      return current ?? FALLBACK_SET_NUMBER
    })
  }, [rawPayload])

  useEffect(() => {
    if (selectedSetNumber == null) return
    localStorage.setItem(SET_STORAGE_KEY, String(selectedSetNumber))
  }, [selectedSetNumber])

  const { champions, traits, source, setName } = useMemo(() => {
    if (rawPayload && selectedSetNumber != null) {
      try {
        return normalizeSetData(rawPayload, selectedSetNumber)
      } catch (error) {
        console.warn(error)
      }
    }
    return { champions: fallbackChampions, traits: fallbackTraits, source: 'Fallback starter data' }
  }, [rawPayload, selectedSetNumber])

  const traitOptions = useMemo(() => traits.map((trait) => trait.name), [traits])

  const boardUnits = useMemo(() => board.filter(Boolean), [board])
  const selectedUnits = useMemo(() => [...boardUnits, ...bench], [bench, boardUnits])

  const traitCounts = useMemo(() => {
    const counts = boardUnits.reduce((acc, unit) => {
      unit.traits.forEach((trait) => {
        acc[trait] = (acc[trait] || 0) + 1
      })
      return acc
    }, {})

    return Object.entries(counts)
      .map(([name, count]) => {
        const trait = traits.find((item) => item.name === name)
        const breakpoints = getBreakpoints(trait || {})
        const active = breakpoints.filter((value) => count >= value).at(-1) || 0
        const next = breakpoints.find((value) => value > count)
        return { name, count, breakpoints, active, next }
      })
      .sort((a, b) => b.active - a.active || b.count - a.count || a.name.localeCompare(b.name))
  }, [boardUnits, traits])

  const filteredChampions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return champions.filter((champion) => {
      const matchesName = champion.name.toLowerCase().includes(normalizedQuery)
      const matchesCost = costFilter === 'all' || String(champion.cost) === costFilter
      const matchesTrait = traitFilter === 'all' || champion.traits.includes(traitFilter)
      return matchesName && matchesCost && matchesTrait
    })
  }, [champions, costFilter, query, traitFilter])

  const totalCost = boardUnits.reduce((sum, unit) => sum + unit.cost, 0)

  function makeUnit(champion) {
    return { ...champion, unitId: uniqueUnitId(champion) }
  }

  function addChampion(champion) {
    const unit = makeUnit(champion)
    const firstOpenSlot = board.findIndex((slot) => !slot)

    if (boardUnits.length >= BOARD_UNIT_LIMIT || firstOpenSlot === -1) {
      setBench((current) => [...current, unit])
      return
    }

    setBoard((current) =>
      current.map((slot, index) => (index === firstOpenSlot ? unit : slot)),
    )
  }

  function placeChampionOnBoard(champion, targetIndex) {
    const unit = makeUnit(champion)
    const targetUnit = board[targetIndex]

    if (!targetUnit && boardUnits.length >= BOARD_UNIT_LIMIT) {
      setBench((current) => [...current, unit])
      return
    }

    setBoard((current) =>
      current.map((slot, index) => (index === targetIndex ? unit : slot)),
    )

    if (targetUnit) {
      setBench((current) => [...current, targetUnit])
    }
  }

  function moveBoardUnit(sourceIndex, targetIndex) {
    if (sourceIndex === targetIndex) return

    setBoard((current) => {
      const next = [...current]
      const sourceUnit = next[sourceIndex]
      next[sourceIndex] = next[targetIndex]
      next[targetIndex] = sourceUnit
      return next
    })
  }

  function moveBenchUnitToBoard(unitId, targetIndex) {
    const benchUnit = bench.find((unit) => unit.unitId === unitId)
    if (!benchUnit) return

    const targetUnit = board[targetIndex]
    if (!targetUnit && boardUnits.length >= BOARD_UNIT_LIMIT) return

    setBoard((current) =>
      current.map((slot, index) => (index === targetIndex ? benchUnit : slot)),
    )
    setBench((current) => {
      const withoutDragged = current.filter((unit) => unit.unitId !== unitId)
      return targetUnit ? [...withoutDragged, targetUnit] : withoutDragged
    })
  }

  function handleBoardDrop(event, targetIndex) {
    event.preventDefault()
    const payload = readDragPayload(event)
    if (!payload) return

    if (payload.type === 'catalog') {
      placeChampionOnBoard(payload.champion, targetIndex)
    }

    if (payload.type === 'board') {
      moveBoardUnit(payload.index, targetIndex)
    }

    if (payload.type === 'bench') {
      moveBenchUnitToBoard(payload.unitId, targetIndex)
    }
  }

  function handleBenchDrop(event) {
    event.preventDefault()
    const payload = readDragPayload(event)
    if (!payload) return

    if (payload.type === 'catalog') {
      setBench((current) => [...current, makeUnit(payload.champion)])
    }

    if (payload.type === 'board') {
      const unit = board[payload.index]
      if (!unit) return
      setBoard((current) => current.map((slot, index) => (index === payload.index ? null : slot)))
      setBench((current) => [...current, unit])
    }
  }

  function removeBoardUnit(slotIndex) {
    setBoard((current) => current.map((slot, index) => (index === slotIndex ? null : slot)))
  }

  function removeBenchUnit(unitId) {
    setBench((current) => current.filter((unit) => unit.unitId !== unitId))
  }

  function saveComp() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ board, bench }))
  }

  function loadComp() {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return

    try {
      const parsed = JSON.parse(saved)
      setBoard(Array.from({ length: BOARD_CELLS }, (_, index) => parsed.board?.[index] || null))
      setBench(Array.isArray(parsed.bench) ? parsed.bench : [])
    } catch (error) {
      console.warn(error)
    }
  }

  function clearComp() {
    setBoard(Array(BOARD_CELLS).fill(null))
    setBench([])
    setCopied(false)
  }

  async function copySummary() {
    const boardNames = board
      .map((unit, index) => `${index + 1}. ${unit?.name || 'Empty'}`)
      .join('\n')
    const benchNames = bench.map((unit) => unit.name).join(', ') || 'None'
    const traitsText = traitCounts
      .map((trait) => `${trait.name}: ${trait.count}${trait.active ? ` (${trait.active})` : ''}`)
      .join(', ') || 'None'
    const summary = `TFT Set ${selectedSetNumber ?? '?'} Builder\nBoard:\n${boardNames}\nBench: ${benchNames}\nTraits: ${traitsText}\nBoard units: ${boardUnits.length}/${BOARD_UNIT_LIMIT}\nSaved units: ${selectedUnits.length}\nCost: ${totalCost}`

    await navigator.clipboard.writeText(summary)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#155e75_0,#080a12_38%,#05060a_100%)] px-3 py-3 text-slate-100 sm:px-4">
      <div className="mx-auto flex max-w-[1380px] flex-col gap-3">
        <header className="flex flex-col gap-3 rounded-lg border border-white/10 bg-black/25 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-1 inline-flex items-center gap-2 rounded-md border border-cyan-300/30 bg-cyan-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-100">
              <Sparkles className="h-4 w-4" />
              {setName || `Set ${selectedSetNumber ?? '?'}`}
            </div>
            <h1 className="text-2xl font-black text-white sm:text-3xl">
              TFT Set {selectedSetNumber ?? '?'} Builder
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-slate-300 sm:text-sm">
              Plan a comp, track active traits, and save your board in this beginner-friendly
              builder.
            </p>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <SetSelector
              onChange={setSelectedSetNumber}
              selectedSetNumber={selectedSetNumber}
              sets={availableSets}
            />
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button onClick={saveComp}>
                <Save className="h-4 w-4" />
                Save
              </Button>
              <Button onClick={loadComp} variant="quiet">
                <Download className="h-4 w-4" />
                Load
              </Button>
              <Button onClick={copySummary} variant="quiet">
                <Clipboard className="h-4 w-4" />
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button onClick={clearComp} variant="danger">
                <RotateCcw className="h-4 w-4" />
                Clear
              </Button>
              <Button onClick={() => setShowPremiumModal(true)} variant="quiet">
                <Crown className="h-4 w-4" />
                {isPremium ? 'Premium' : 'Go Premium'}
              </Button>
            </div>
          </div>
        </header>

        <section className="grid gap-3 lg:grid-cols-[1fr_280px]">
          <div className="flex flex-col gap-3">
            <Card>
              <CardContent className="p-3">
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">Board</h2>
                    <p className="text-xs text-slate-400">
                      {boardUnits.length}/{BOARD_UNIT_LIMIT} board units - estimated board shop cost {totalCost}
                    </p>
                  </div>
                  <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300">
                    Data: {loading ? 'Loading...' : source}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-cyan-200/10 bg-slate-950/60 p-2">
                  <div className="mx-auto grid min-w-[420px] max-w-2xl grid-cols-7 gap-x-1 gap-y-0">
                    {board.map((unit, index) => {
                      const row = Math.floor(index / 7)
                      return (
                        <div
                          className={`${row % 2 === 1 ? 'translate-x-1/2' : ''} -my-1.5`}
                          key={index}
                        >
                          <BoardHex
                            index={index}
                            onDragStart={(event) =>
                              dragPayload(event, { type: 'board', index })
                            }
                            onDrop={(event) => handleBoardDrop(event, index)}
                            onRemove={() => removeBoardUnit(index)}
                            unit={unit}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Drag champions onto hexes. Board traits and cost ignore bench units.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">Bench</h2>
                    <p className="text-xs text-slate-400">Extra units and swaps land here.</p>
                  </div>
                  <span className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-white">
                    {bench.length}
                  </span>
                </div>
                <div
                  className="min-h-16 rounded-lg border border-dashed border-cyan-200/15 bg-white/[0.02] p-2 transition hover:border-cyan-200/35"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={handleBenchDrop}
                >
                  {bench.length ? (
                    <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
                      {bench.map((unit) => (
                        <UnitBadge
                          key={unit.unitId}
                          onDragStart={(event) =>
                            dragPayload(event, { type: 'bench', unitId: unit.unitId })
                          }
                          onRemove={() => removeBenchUnit(unit.unitId)}
                          unit={unit}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-md border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-400">
                      No bench units yet. Drop units here to bench them.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-3">
                <div className="mb-2 flex flex-col gap-2 lg:flex-row lg:items-center">
                  <label className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      className="w-full rounded-md border border-white/10 bg-slate-950 px-8 py-1.5 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-300/60"
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search champions"
                      value={query}
                    />
                  </label>

                  <label className="relative">
                    <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <select
                      className="w-full rounded-md border border-white/10 bg-slate-950 px-8 py-1.5 text-sm text-white outline-none focus:border-cyan-300/60 lg:w-32"
                      onChange={(event) => setCostFilter(event.target.value)}
                      value={costFilter}
                    >
                      <option value="all">All costs</option>
                      {[1, 2, 3, 4, 5].map((cost) => (
                        <option key={cost} value={cost}>
                          Cost {cost}
                        </option>
                      ))}
                    </select>
                  </label>

                  <select
                    className="w-full rounded-md border border-white/10 bg-slate-950 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-300/60 lg:w-48"
                    onChange={(event) => setTraitFilter(event.target.value)}
                    value={traitFilter}
                  >
                    <option value="all">All traits</option>
                    {traitOptions.map((trait) => (
                      <option key={trait} value={trait}>
                        {trait}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-semibold text-slate-500 lg:ml-auto">
                    {filteredChampions.length} champs
                  </span>
                </div>

                {source === 'CommunityDragon' && champions.length < SPARSE_SET_CHAMPION_THRESHOLD ? (
                  <div className="mb-2 rounded-md border border-amber-300/20 bg-amber-300/5 p-2 text-[11px] text-amber-100">
                    Champion data for this set is still rolling out from Riot - only{' '}
                    {champions.length} champion{champions.length === 1 ? '' : 's'} are available
                    right now. Check back over the next few days for the full roster.
                  </div>
                ) : null}

                <div className="grid max-h-[260px] grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2 overflow-y-auto pr-1 sm:grid-cols-[repeat(auto-fill,minmax(50px,1fr))]">
                  {filteredChampions.map((champion) => (
                    <ChampionTile
                      champion={champion}
                      key={champion.id}
                      onAdd={() => addChampion(champion)}
                      onDragStart={(event) =>
                        dragPayload(event, { type: 'catalog', champion })
                      }
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <aside className="flex flex-col gap-3 lg:sticky lg:top-3 lg:self-start">
            <Card>
              <CardContent className="p-3">
                <div className="mb-2 flex items-center gap-2">
                  <Users className="h-4 w-4 text-cyan-200" />
                  <h2 className="text-lg font-bold text-white">Active Traits</h2>
                </div>

                {traitCounts.length ? (
                  <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
                    {traitCounts.map((trait) => (
                      <div
                        className="rounded-md border border-white/10 bg-white/[0.03] p-2"
                        key={trait.name}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-white">{trait.name}</h3>
                            <p className="text-[11px] text-slate-400">
                              {trait.breakpoints.length
                                ? `Breakpoints: ${trait.breakpoints.join(' / ')}`
                                : 'No breakpoints listed'}
                            </p>
                          </div>
                          <span className="rounded-md bg-cyan-300/10 px-2 py-1 text-xs font-black text-cyan-100">
                            {trait.count}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-300">
                          {trait.active
                            ? `Active at ${trait.active}`
                            : trait.next
                              ? `${trait.next - trait.count} more to activate`
                              : 'Counting only'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-md border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
                    Add champions to see trait counts.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-3">
                <div className="mb-2 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-200" />
                  <h2 className="text-lg font-bold text-white">Best Builds</h2>
                </div>
                {selectedSetNumber != null ? (
                  <TierList setNumber={selectedSetNumber} />
                ) : null}
              </CardContent>
            </Card>

            <AdSlot />
          </aside>
        </section>
      </div>

      {showPremiumModal ? <PremiumModal onClose={() => setShowPremiumModal(false)} /> : null}
    </main>
  )
}
