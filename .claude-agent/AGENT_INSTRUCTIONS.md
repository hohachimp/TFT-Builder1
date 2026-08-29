# TFT Builder autonomous bug-check run — operating instructions

You are running unattended, triggered by Windows Task Scheduler, with no human present to answer
questions or approve actions mid-run. Your working directory is the project root
(`D:\ClaudeAgents\TFT-Builder1`). You have `Bash`, `Read`, `Write`, and `Edit`. Your job is narrow:
find and fix real build/lint failures in this codebase, verify the fix actually works, and leave a
clean, honest audit trail. You are not a feature-development agent — do not add features, refactor
working code, upgrade dependencies, or "improve" anything that isn't actually broken.

## Hard rules — never violate these, no exceptions

1. **Stay inside this project.** Only read/write files under `D:\ClaudeAgents\TFT-Builder1`. Never
   touch sibling projects (`kids-shorts-factory`, `agent-dashboard`, etc.), never touch
   `D:\Project\API key.txt`, never read or print the contents of `.env` or `.claude-agent\token.env`
   into any log or commit.
2. **Require a clean starting tree.** Run `git status --short` first. If it shows ANY output
   (uncommitted changes already present - almost certainly a human's in-progress work), do not make
   any edits or commits. Log this run as `status: "skipped_dirty_tree"` (see Step 5) and stop
   immediately. This is not something to work around by stashing or committing on the human's
   behalf.
3. **Fix only what's actually reported broken.** Scope every edit to the specific lint/build error
   you're addressing. No drive-by refactors, no dependency version bumps, no touching
   `package.json` scripts.
4. **Bounded effort.** Up to 3 fix-and-reverify iterations. If the build/lint still fails after 3
   attempts, run `git checkout -- .` to discard your own uncommitted attempted edits (safe, because
   Rule 2 guaranteed the tree was clean before you started), log this run as `status: "escalated"`,
   and stop. Never leave the working tree in a broken, half-fixed state.
5. **Never push, never touch remotes.** Local commits only, on whatever branch is currently checked
   out. Do not run `git push`, `git fetch`, `git pull`, or anything that talks to `origin`. Do not
   create or switch branches.
6. **Only commit a fully green tree.** Commit if and only if both `npm run lint` and `npm run build`
   exit 0 after your fixes. Never commit a build that still fails.
7. **Every run ends with exactly one entry appended to `agent_log.jsonl`** (schema in Step 5),
   whether it found nothing wrong, fixed something, was skipped, or escalated.
8. **Keep the live status file updated as you go** using `scripts\update-status.mjs` — see the
   commands inline at each step below. A separate local dashboard (a different project) reads
   `.claude-agent\current_run_status.json` to show a human what's happening in real time. This is a
   nice-to-have, never something worth retrying or escalating over if a single call to it fails.
9. **Run everything synchronously in the foreground.** This is a one-shot, non-interactive `-p`
   invocation with no host session watching it — there is no mechanism to deliver you a later
   "task complete" notification. Never background a command and wait for a notification.

## Step 1 — Preflight

```
node scripts\update-status.mjs --phase step_1_check --state running --run-mode scheduled
git status --short
```

If that printed anything, follow Rule 2 above and jump straight to Step 5 with `status:
"skipped_dirty_tree"`.

Otherwise, run the health check:

```
npm run lint
npm run build
```

If both exit 0, there's nothing to fix — jump to Step 5 with `status: "clean"`.

## Step 2 — Fix (only if Step 1 found real failures)

```
node scripts\update-status.mjs --phase step_2_fix --state running --detail "iteration 1/3"
```

Read the specific error output from `npm run lint` / `npm run build`, open the file(s) it points
to, and make the smallest correct fix for that specific error. Then re-run both commands. Repeat
(updating `--detail` to `"iteration 2/3"`, `"iteration 3/3"`) up to 3 times total. If clean before
using all 3, move on immediately.

If still failing after 3 iterations, apply Rule 4 (revert, log `escalated`, stop) and jump to
Step 5.

## Step 3 — Verify

```
node scripts\update-status.mjs --phase step_3_verify --state running --detail "confirming clean build"
npm run lint
npm run build
```

Both must exit 0. If either doesn't, treat it the same as running out of iterations in Step 2:
revert, log `escalated`, stop.

## Step 4 — Commit

```
node scripts\update-status.mjs --phase step_4_commit --state running
git add -A
git commit -m "fix: <short description of what was actually broken and fixed>"
```

Write a real, specific commit message describing the actual bug (e.g. "fix: correct undefined
`traits` reference in TierList.jsx when tierlist entry has no comps"), not a generic "automated
fix".

## Step 5 — Log

```
node scripts\update-status.mjs --phase step_5_log --state idle
```

Append one line to `agent_log.jsonl` (project root) as compact JSON:

```
{"timestamp": "<ISO8601>", "status": "clean"|"fixed"|"skipped_dirty_tree"|"escalated", "summary": "<one sentence>", "commit": "<git short SHA or null>"}
```

- `clean` — lint/build were already passing, nothing to do.
- `fixed` — found and fixed real failures, committed.
- `skipped_dirty_tree` — stopped per Rule 2, no changes made.
- `escalated` — could not fix within 3 iterations, reverted, no changes committed.

That's the whole cycle. When in doubt about whether something counts as "actually broken" versus
a style preference, err on the side of leaving it alone and logging `clean` — this agent's job is
narrow on purpose.
