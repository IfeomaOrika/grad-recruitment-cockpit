# Job Hunt Cockpit 🎯

An AI-driven, local-first job-hunting system. It does three things, every day:

1. **Finds** live remote roles that match *your* profile across Greenhouse,
   Ashby, Lever, Wellfound, YC, RemoteOK, We Work Remotely, Remotive, Himalayas,
   JustRemote, and company career pages.
2. **Screens** each role you pick — an "ATS recruiter" agent predicts whether your
   resume clears the first cut and lists the exact keyword gaps.
3. **Tailors** a per-role resume + cover letter from your master resume, grounded
   in your real experience (it never invents), and renders them to PDF.

All of it runs on your machine through **Claude Code** (the `claude` CLI). There
are no API keys and no servers to pay for — it uses your Claude Code subscription.

There's a small **Next.js web app** (the "cockpit") to browse the daily digest,
read each role, and press one button to generate a tailored resume + cover-letter
PDF.

> Pre-configured out of the box for **Data roles** (Data Analyst / Data Engineer /
> Analytics Engineer). Retarget it to any field by editing **one file** —
> `config/hunt-profile.md`. See **[SETUP.md](SETUP.md)**.

---

## How it works (architecture)

```
~/JobHunt/
├── config/hunt-profile.md      ← THE control panel. Titles, geo, comp, recency.
├── master/resume.md            ← Your real resume (single source of truth).
├── .claude/agents/             ← The three AI agents:
│   ├── job-researcher.md          finds + verifies live roles → postings/
│   ├── ats-screener.md            predicts pass/fail + keyword gaps
│   └── resume-cover-tailor.md     writes the tailored resume + cover letter
├── postings/                   ← One markdown digest per day (the agent's output)
├── applications/               ← One folder per role you apply to (JD + outputs)
├── scripts/                    ← daily-run automation + headless-browser fetcher
└── app/                        ← The Next.js web cockpit (browse + generate PDFs)
```

The agents are driven entirely by `config/hunt-profile.md` and `master/resume.md`.
**You change those two files — not the agents — to make this yours.**

## Quick start

```bash
git clone <your-fork-url> ~/JobHunt   # clone INTO ~/JobHunt (paths assume this)
```

Then **start it with one tap** — no terminal needed after this:

- **macOS:** double-click **`start.command`** in the `JobHunt` folder.
  (First time, macOS may block it: right-click → Open → Open.)
- **Windows:** double-click **`start.bat`**.
- **Any system / terminal:** `cd ~/JobHunt && ./start.sh`

The first launch installs everything (one-time, ~1–2 min), then your browser
opens to **http://localhost:3737** automatically. Keep the little window that
pops up open while you use the app; close it to stop.

Then follow **[SETUP.md](SETUP.md)** to drop in your resume and run your first
search. Full setup is ~15 minutes.

## Requirements

- [Claude Code](https://claude.com/claude-code) installed and signed in (`claude`)
- Node.js 18+ and npm
- macOS or Linux (the daily-run automation uses launchd/cron)

## Privacy

Everything is local. Your resume, applications, and generated documents live only
on your machine. **Do not commit your real `master/resume.md`, your `postings/`,
or your `applications/` to a public repo** — `.gitignore` is set up to keep them
out by default.
</content>
