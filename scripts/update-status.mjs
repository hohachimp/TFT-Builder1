#!/usr/bin/env node
// Writes .claude-agent/current_run_status.json, merging over the previous contents so fields
// you don't pass this call (e.g. topic-equivalent fields) carry over. Mirrors the convention
// documented in D:\ClaudeAgents\agent-dashboard\PROJECT_INTEGRATION.md.
//
// Usage: node scripts/update-status.mjs --phase step_2_fix --state running --detail "fixing lint error in App.jsx"

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const STATUS_PATH = join(__dirname, '..', '.claude-agent', 'current_run_status.json')

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2)
      const value = argv[i + 1]
      args[key] = value
      i += 1
    }
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
const previous = existsSync(STATUS_PATH) ? JSON.parse(readFileSync(STATUS_PATH, 'utf8')) : {}

const now = new Date().toISOString()
const next = {
  ...previous,
  run_id: args.state === 'running' && previous.state !== 'running' ? now : previous.run_id || now,
  started_at: previous.state === 'running' ? previous.started_at : previous.started_at || now,
  updated_at: now,
  ...(args.phase ? { phase: args.phase } : {}),
  ...(args.detail ? { detail: args.detail } : {}),
  ...(args.state ? { state: args.state } : {}),
  ...(args['run-mode'] ? { run_mode: args['run-mode'] } : {}),
}

writeFileSync(STATUS_PATH, JSON.stringify(next, null, 2) + '\n')
console.log(`status -> ${next.phase || '?'} / ${next.state || '?'}${next.detail ? `: ${next.detail}` : ''}`)
