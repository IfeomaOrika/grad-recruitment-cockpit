---
owner: <YOUR NAME>            # ← EDIT
last_updated: <YYYY-MM-DD>     # ← EDIT
---

# Hunt Profile — locked parameters

This is the single most important file in the whole system. **All three agents
(researcher, ATS screener, tailor) MUST read this file before acting.** Change
the rules here and the whole hunt re-targets — you almost never need to edit the
agent files themselves.

> This starter ships pre-configured for **Data roles** (Data Analyst, Data
> Engineer, Analytics Engineer). Every line marked `← EDIT` is yours to change.

## Target role
- **Titles in scope (surface roles matching ANY of these):**
  1. Data Analyst
  2. Senior Data Analyst
  3. Analytics Engineer
  4. Senior Analytics Engineer
  5. Data Engineer
  6. Senior Data Engineer
  7. Business Intelligence (BI) Analyst / BI Developer / BI Engineer
  8. Associate / Junior Data Analyst
  9. Associate / Junior Data Engineer
- **DO NOT surface:** Lead, Staff, Principal, Director, Head of Data, VP Data,
  Chief Data Officer, or anything requiring people-management of a team.
  *(← EDIT this drop-list if you DO want senior/lead titles.)*
- **YOE gate:** Surface roles asking for **0–8 years** of experience. Drop roles
  asking for 9+ years. *(← EDIT the band to match your experience.)*
- **Title-matching note for the tailor:** The header title in the tailored
  resume must match the JD's title verbatim. "Analytics Engineer" JD → header
  reads "Analytics Engineer." Don't upgrade or downgrade. The summary should
  mirror the JD's level language.
- **Specialization:** Generalist data practitioner comfortable across SQL,
  Python, warehouse modeling (dbt), and BI/dashboarding. When a JD lists tasks
  that are realistically AI-augmented (SQL generation, pipeline scaffolding,
  data-doc generation, dashboard spec drafting, data-quality test writing), the
  tailor SHOULD weave AI fluency into the resume — framed as "uses AI to ship
  faster," not as "AI specialist." *(← EDIT to your real specialization.)*

## Geography & work mode
- **Remote only.** No hybrid, no on-site. *(← EDIT if you'll take hybrid.)*
- **Eligible employer countries:** US, Canada, Europe (UK, EU, EEA), plus direct
  company career pages of remote-friendly companies in those geos. *(← EDIT.)*
- **Candidate location:** `<YOUR CITY>, Nigeria (WAT / UTC+1)` ← EDIT. Surface
  roles that **explicitly accept Africa-based / global remote** OR are **silent
  on candidate location**. Skip roles that hard-require US/Canada/EU work
  authorization UNLESS they explicitly say "global remote / contractor OK."
  *(This is the rule that keeps the hunt to roles a Nigeria-based candidate can
  actually take. Edit the country if you're elsewhere.)*
- **Working hours:** You work Nigerian business hours (WAT, ~9am–6pm). Employer
  can be in any timezone. Surface any-timezone roles freely. ONLY skip / flag
  roles that mandate strict overlap incompatible with WAT business hours (e.g.
  "must work 9–5 PST," "must overlap 6+ hrs with US Pacific"). Loose overlap
  (e.g. "2–4 hrs overlap with EU/US East") is FINE — tag `[OVERLAP-OK]`.

## Employment type
- **Both employee (W2-equivalent) AND independent-contractor roles are in
  scope.** This starter does NOT restrict to contractor-only.
- *(← EDIT: If you want CONTRACTOR-ONLY, change this line to: "Contractor /
  freelance / B2B roles ONLY. Drop full-time-employee-only roles." The
  researcher will then drop W2-only postings.)*

## Compensation floor
- **Minimum:** USD 2,000 / month NET take-home. *(← EDIT.)*
- Treat that as ~USD 30k–35k gross/year contractor floor (after tax + fees) or
  ~USD 40k+ gross/year W2-equivalent.
- Surface roles below the floor only if otherwise exceptional — flag
  `[BELOW FLOOR]`.
- If the JD has no comp band, mark `[COMP UNKNOWN]` and surface it.

## Recency
- The researcher verifies every role is **currently live** (it re-fetches the
  apply URL) and re-checks the prior 2 days, dropping anything closed.
- It does NOT, by default, drop roles by posting age. *(← EDIT: to only show
  fresh postings, add: "Drop roles with a visible posting date older than 14
  days." The researcher will then gate on the JD's posted date when shown.)*

## Job boards in scope
- LinkedIn (search-only via Google `site:linkedin.com/jobs`)
- Greenhouse-hosted boards (`site:boards.greenhouse.io "<title>" remote`)
- Ashby-hosted boards (`site:jobs.ashbyhq.com "<title>" remote`)
- Lever-hosted boards (`site:jobs.lever.co "<title>" remote`)
- Wellfound (formerly AngelList Talent)
- Otta / Welcome to the Jungle
- YC Work at a Startup
- RemoteOK, We Work Remotely, Remotive, Himalayas, JustRemote
- Direct company career pages for known remote-friendly, data-heavy companies

## Output cadence
- Researcher can run **daily** (e.g. 07:00 your time via launchd/cron) or be run
  on demand from the web app's "Run now" button.
- Daily target: **5–10 roles** matching the profile, deduped against prior days.
  If fewer than 5 net-new match after filtering, surface them anyway and note the
  shortfall at the top of the file. Don't pad with low-fit roles.
- Daily output: `~/JobHunt/postings/YYYY-MM-DD.md` — list of new roles, each
  heading a clickable markdown link to the apply URL.
- You review the daily file, pick roles, and trigger the tailor per-role.

## Application workflow
1. Researcher → daily postings file.
2. You pick a role, create `~/JobHunt/applications/<company>-<role-slug>/` and
   drop the JD in `jd.md`.
3. ATS screener reads `master/resume.md` + the JD, outputs `screener-report.md`
   with keyword gaps + a first-cut PASS/BORDERLINE/FAIL prediction.
4. Tailor reads JD + master resume + screener report → outputs `resume.md` and
   `cover-letter.md` in that folder. (The web app's "Generate" button does this
   for you.)
5. You apply yourself.

## Voice (cover letters)
- Direct, concrete, outcomes-first. No "I'm passionate about." No "synergies."
- One specific story per cover letter, not a tour of the resume.
- Three short paragraphs max. Under 250 words.
</content>
</invoke>
