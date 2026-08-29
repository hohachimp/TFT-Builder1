#!/usr/bin/env node
// Exploratory script: pulls a small sample of real Challenger-ladder TFT matches using a
// personal Riot Developer API key and prints/writes an aggregated comp summary.
//
// This is for local, personal testing only - a Development key is rate-limited (20 req/1s,
// 100 req/2min) and expires every 24h, and Riot's terms don't allow using it to power a public
// product. It is intentionally NOT wired into the app's real tierlist.json or into the weekly
// scheduled research agent - see the "Data sourcing decision" discussion in project history.
// Getting a Production key (which requires an already-deployed app to apply with) is the correct
// path before any of this could power the live site.
//
// Usage:
//   1. Copy .env.example to .env and paste in a fresh RIOT_API_KEY (developer.riotgames.com)
//   2. node scripts/fetch-riot-tierlist.mjs [challengerSampleSize]

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

function loadEnv() {
  try {
    const text = readFileSync(join(ROOT, '.env'), 'utf8')
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      const value = trimmed.slice(eq + 1).trim()
      if (!(key in process.env)) process.env[key] = value
    }
  } catch {
    // no .env file yet - fall through, the API key check below will explain what's missing
  }
}

loadEnv()

const API_KEY = process.env.RIOT_API_KEY
const PLATFORM = process.env.RIOT_PLATFORM || 'na1'
const ROUTING = process.env.RIOT_ROUTING || 'americas'
const SAMPLE_SIZE = Number(process.argv[2]) || 8

if (!API_KEY) {
  console.error(
    'RIOT_API_KEY is not set. Copy .env.example to .env and paste in a fresh key from ' +
      'https://developer.riotgames.com/ (Development keys expire every 24h).',
  )
  process.exit(1)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function riotFetch(url) {
  const response = await fetch(url, { headers: { 'X-Riot-Token': API_KEY } })
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url}`)
  }
  return response.json()
}

async function getChallengerPuuids(limit) {
  const league = await riotFetch(
    `https://${PLATFORM}.api.riotgames.com/tft/league/v1/challenger`,
  )
  return (league.entries || [])
    .sort((a, b) => b.leaguePoints - a.leaguePoints)
    .slice(0, limit)
    .map((entry) => entry.puuid)
    .filter(Boolean)
}

async function getLatestMatchId(puuid) {
  const ids = await riotFetch(
    `https://${ROUTING}.api.riotgames.com/tft/match/v1/matches/by-puuid/${puuid}/ids?count=1`,
  )
  return ids[0]
}

async function getMatch(matchId) {
  return riotFetch(`https://${ROUTING}.api.riotgames.com/tft/match/v1/matches/${matchId}`)
}

function summarizeParticipant(participant) {
  const activeTraits = (participant.traits || [])
    .filter((trait) => trait.tier_current > 0)
    .map((trait) => trait.name)
    .sort()
  const units = (participant.units || []).map((unit) => ({
    name: unit.character_id,
    tier: unit.tier,
    items: unit.itemNames || [],
  }))
  return { placement: participant.placement, activeTraits, units }
}

async function main() {
  console.log(`Fetching top ${SAMPLE_SIZE} Challenger puuids from ${PLATFORM}...`)
  const puuids = await getChallengerPuuids(SAMPLE_SIZE)
  console.log(`Got ${puuids.length} players. Fetching their most recent match each...`)

  const samples = []
  for (const puuid of puuids) {
    try {
      const matchId = await getLatestMatchId(puuid)
      await sleep(1200) // stay well under the dev-key rate limit
      if (!matchId) continue
      const match = await getMatch(matchId)
      await sleep(1200)
      const participant = match.info?.participants?.find((p) => p.puuid === puuid)
      if (participant) samples.push(summarizeParticipant(participant))
    } catch (error) {
      console.warn(`Skipping one player: ${error.message}`)
    }
  }

  const outDir = join(ROOT, 'scripts', 'output')
  mkdirSync(outDir, { recursive: true })
  const outPath = join(outDir, `riot-sample-${Date.now()}.json`)
  writeFileSync(outPath, JSON.stringify({ platform: PLATFORM, sampleSize: samples.length, samples }, null, 2))

  console.log(`\nWrote ${samples.length} sampled boards to ${outPath}`)
  console.log('This is raw sample output for your own inspection only - not consumed by the app.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
