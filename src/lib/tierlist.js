const TIERLIST_URL = '/data/tierlist.json'

export async function fetchTierlistForSet(setNumber) {
  try {
    const response = await fetch(TIERLIST_URL)
    if (!response.ok) return null

    const data = await response.json()
    return data?.[String(setNumber)] || null
  } catch (error) {
    console.warn(error)
    return null
  }
}
