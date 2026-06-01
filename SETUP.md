# Setup — get your own job hunt running in ~15 minutes

You need: **Claude Code** installed and signed in, plus **Node.js 18+**.

> The simplest path: open this whole folder in Claude Code and say:
> **"Read SETUP.md and walk me through setting this up for me."**
> Claude will do most of the steps below with you.

---

## 1. Clone into `~/JobHunt`

The agents reference paths like `~/JobHunt/...`, so clone into your home folder
with that exact name:

```bash
git clone <your-fork-url> ~/JobHunt
```

Then start the app the easy way — **double-click `start.command`** (macOS) or
**`start.bat`** (Windows) inside the `JobHunt` folder. The first launch installs
everything and opens your browser to http://localhost:3737 automatically.
(Terminal alternative: `cd ~/JobHunt && ./start.sh`.)

From now on, opening the app = double-click that file. No terminal needed.

## 2. Put in your resume

Open `master/resume.md` and replace every `<PLACEHOLDER>` with your real
information. This is the **single source of truth** — the agents never claim
anything that isn't in this file. Be specific with numbers.

Tip: if you have a PDF/Word resume, paste it into Claude and say *"convert this
into the format of master/resume.md"*, then check it line by line.

## 3. Set your hunt parameters

Open `config/hunt-profile.md`. It ships configured for **Data roles**. Edit every
line marked `← EDIT`:

- Your name + location/country (the geography rule is what keeps results to jobs
  you're actually eligible for).
- Confirm or change the **titles in scope**.
- Your years-of-experience band, comp floor.
- Employee vs contractor (it allows both by default).

**Want different roles than data?** Just rewrite the "Target role" section. Or
let Claude do it — see the ready-made prompt at the bottom of this file.

## 4. Run your first search

From inside Claude Code in the `~/JobHunt` folder:

```
Run the job-researcher subagent. Read ~/JobHunt/config/hunt-profile.md and
~/JobHunt/.claude/agents/job-researcher.md first, then write today's digest to
~/JobHunt/postings/<today's date>.md. Don't ask me anything — just run it.
```

When it finishes, open the cockpit:

```bash
cd ~/JobHunt/app && npm run dev      # http://localhost:3737
```

You'll see today's roles. Click into any one to read the full JD.

## 5. Apply to a role (screen → tailor → PDF)

1. In the web app, open a role and click **Generate**. Behind the scenes it runs
   the **ATS screener** then the **tailor**, and renders a resume + cover-letter
   PDF tailored to that exact job.
2. Or do it manually: create `applications/<company>-<role-slug>/`, drop the job
   description into `jd.md`, then ask Claude to "run the ats-screener then the
   resume-cover-tailor for `<that folder>`."
3. Review the output (the tailor will sometimes pause to **ask you** about
   experience the JD wants that isn't yet on your resume — answer honestly, it
   won't invent).
4. Apply yourself.

## 6. (Optional) Run it automatically every morning

`scripts/daily-run.sh` runs the researcher and emails you the digest. To schedule
it daily, ask Claude: *"set up daily-run.sh to run every morning at 7am via
launchd"* and give it your email in `scripts/send-digest.sh` (the `RECIPIENT`
line).

---

## Retarget to ANY field — copy/paste this prompt

If you'd rather not hand-edit the config, paste this into Claude Code from the
`~/JobHunt` folder (change the role list to whatever you want):

> Read `config/hunt-profile.md` and the three agents in `.claude/agents/`. I want
> to retarget this whole system from data roles to **<YOUR ROLES, e.g. "UX
> Designer / Product Designer / UX Researcher">**. Update the "Target role" and
> "Job boards in scope" sections of `config/hunt-profile.md` accordingly
> (titles, the drop-list of too-senior titles, YOE band), and update the title
> lists and the direct-board listing URLs inside `.claude/agents/job-researcher.md`
> so its searches use my new titles. Keep my geography, comp, and employment-type
> rules. Don't touch `master/resume.md`. Show me a diff before saving.

That's the same way this starter was retargeted from PM roles to data roles.

---

## What NOT to commit

`.gitignore` already excludes your real data. Keep it that way: never push your
filled-in `master/resume.md`, your `postings/`, or your `applications/` to a
public repo. They contain personal information.
</content>
