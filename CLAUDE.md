# Working in this repo (for Claude Code)

This is a local-first, AI-driven job-hunting system. If the user asks you to set
it up or help them use it, read these first:

1. `SETUP.md` — the human setup guide. Walk the user through it.
2. `config/hunt-profile.md` — the control panel (titles, geography, comp,
   recency, employment type). **This file is authoritative** for the three agents.
3. `master/resume.md` — the user's resume (single source of truth). Never invent
   experience beyond what's here.
4. `.claude/agents/` — three subagents:
   - `job-researcher` — finds + verifies live roles, writes `postings/<date>.md`
   - `ats-screener` — predicts pass/fail + keyword gaps for a chosen role
   - `resume-cover-tailor` — writes the tailored resume + cover letter

## Common requests and how to handle them
- **"Set this up for me"** → walk through `SETUP.md`. Help convert their existing
  resume into `master/resume.md`. Help them edit the `← EDIT` lines in
  `config/hunt-profile.md`.
- **"Find me jobs today"** → run the `job-researcher` subagent (read the profile +
  agent file first), write to `postings/<today>.md`.
- **"Retarget to <field>"** → edit the "Target role" and "Job boards in scope"
  sections of `config/hunt-profile.md`, and the title lists + listing URLs in
  `.claude/agents/job-researcher.md`. Show a diff before saving.
- **"Tailor my resume for <role>"** → ensure a `screener-report.md` exists (run
  `ats-screener` first), then run `resume-cover-tailor`. The tailor may pause to
  ask the user about adjacent experience — that's intended; don't bypass it.

## Rules
- Never fabricate experience. The tailor asks the user when a JD wants something
  not on the master resume but plausibly adjacent.
- Never commit the user's real `postings/` or `applications/` to a public repo.
- The web app (`app/`) runs on http://localhost:3737 via `npm run dev`.

## The web app
This is a recent version of Next.js with breaking changes vs. older training
data. Read `node_modules/next/dist/docs/` before writing app code.
</content>
