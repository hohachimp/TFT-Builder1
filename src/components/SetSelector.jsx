export default function SetSelector({ sets, selectedSetNumber, onChange }) {
  if (!sets.length) return null

  return (
    <select
      className="w-full rounded-md border border-white/10 bg-slate-950 px-3 py-1.5 text-sm text-white outline-none focus:border-cyan-300/60 sm:w-44"
      onChange={(event) => onChange(Number(event.target.value))}
      value={selectedSetNumber ?? ''}
    >
      {sets.map((set) => (
        <option key={set.number} value={set.number}>
          Set {set.number}{set.name ? ` — ${set.name}` : ''}
        </option>
      ))}
    </select>
  )
}
