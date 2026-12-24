# Task: find the Hacker News article about a fold-and-cut paper album tool

## Quick overview

- This is a research log. It has no code of its own.
- **Result:** the tool is [fanzines.app](https://fanzines.app/). It puts 8 pages on one A4 sheet,
  which you print, fold and cut into a booklet.
- **Runnable version:** a local fork without the paid packages is in
  [`../fanzines-fork`](../fanzines-fork/README.md), at the repository root. It needs Node 24 or newer.
- **Run it:** see [Local fork](#local-fork-option-b-built-2026-12-21). Start the `cd fanzines-fork`
  commands from the repository root, not from this directory.

## Task

**Goal.** Find the HN article (tutorial/guide) for a tool that:
- prints pictures/images rotated onto A4 paper,
- prints double-sided,
- then you fold and cut with scissors,
- and end up with a physical album/booklet.

**Source to search.** Hacker News, via the Algolia HN Search API (`hn.algolia.com/api/v1`).

**Time range.** "Past weeks" first (2026-11 → 2026-12). If nothing: all of 2026
(epoch 1767225600 = 2026-01-01 00:00 UTC), then widen if needed.

**Method.** Incremental search over pagination:
1. Query candidate keywords one at a time.
2. Page through results, log what was seen.
3. Check each candidate story; decide match / no match with a reason.
4. Stop when the article is found. Log every query and its result below.

## Task list

- [x] 1. Create this README with the task list and search log.
- [x] 2. Query: `booklet` — 442 hits; no match in top 40.
- [x] 3. Query: `fold` — 4305 hits; found the story on page 1 (row 5).
- [x] 4. Query: `A4` + `print` — same story confirmed (rows 2 and 8 of the hit list).
- [x] 5. Query: `album` — 294 hits; no better match.
- [x] 6. Query: `duplex` / `double-sided` — no print-fold tool found (all voice AI).
- [x] 7. Query: `imposer` — no match (all politics/tariffs noise).
- [x] 8. Verify candidate: item 50559719 + comment thread + blog article + tool site.
- [x] 9. Page through full 2026 range — not needed, match found on the first pass.
- [x] 10. Confirm the found article (title, date, tool name, link). Done.
- [x] 11. Write the verdict into this README and commit. Done.

## Search log

| # | Query | Range | Hits checked | Result |
|---|-------|-------|--------------|--------|
| 1 | `booklet` | 2026 | top 40 of 442 | no match |
| 2 | `fold` | 2026 | top 40 of 4305 | **match** (50559719) |
| 3 | `A4` | 2026 | top 40 of 204 | **match** (50559719, 50821398) |
| 4 | `album` | 2026 | top 40 of 294 | no better match |
| 5 | `imposer` | 2026 | top 40 of 2621 | no match |
| 6 | `duplex` | 2026 | top 40 of 70 | no match (voice AI noise) |

## Findings

**The article is found.**

- **HN story:** "Making 8-page foldable zines from a single A4 sheet in the browser"
  - Date: 2026-11-19. Points: 324. Author: krthr.
  - HN thread: https://news.ycombinator.com/item?id=50559719
  - Linked article: "Paper, folds, and what's new in fanzines.app" by Wilson Tovar (krthr),
    2026-11-19, on krthr.co.
- **Follow-up story:** "8-page foldable A4 zines in the browser: templates, risograph inks,
  offline mode" — 2026-12-09, same author.
  - HN thread: https://news.ycombinator.com/item?id=50821398
  - Linked article: "templates-filters-and-exports-in-fanzines-app", same author.
- **The tool:** [fanzines.app](https://fanzines.app/) — live now (checked 2026-12-21, HTTP 200).
  You lay out 8 pages with photos and text in the browser. On export it places all 8 panels on
  one A4 grid, with the top row rotated 180°, and produces a 300 DPI PDF. You print it, fold the
  sheet three times, cut the center crease with scissors, and get an 8-page booklet with no
  staples or glue. Everything stays local; no photos are uploaded.
- **Note:** krthr.co now returns 404 for all pages (checked 2026-12-21). The blog posts survive
  on the Wayback Machine:
  - http://web.archive.org/web/20261220141904/https://krthr.co/paper-folds-and-whats-new-in-fanzines-app/
  - http://web.archive.org/web/20261209131112/https://krthr.co/templates-filters-and-exports-in-fanzines-app/
- **Related tools named in the comment thread** (same technique, different implementations):
  - pdfimpose.it — online imposition service, full code available.
  - pocketmod.com — the classic 8-page one-sheet fold (predecessor of this idea).
  - Bookbinder JS — "Single Sheet Zine - 8 per side" fold algorithm.
  - `pdftk` cat with `south` rotations — the command-line equivalent.

## Tool license and reuse

**Yes, the source is public: [github.com/krthr/fanzines](https://github.com/krthr/fanzines).**
License: **Apache-2.0** (verified in the repo, checked 2026-12-21; last push same day).
Language: TypeScript. Stack: AdonisJS 7 backend + Vue 3/Konva/jsPDF frontend.

Reuse rules under Apache-2.0:
1. You may use, modify, redistribute and sell derived works. No copyleft.
2. Keep the copyright and license notices; add a NOTICE file for changes you make.
3. The license includes an express patent grant from the author.

Two practical limits (not license limits):
- The repo depends on `@adonisplus/*` packages from the AdonisJS Plus registry; running it
  needs a paid/registered token in `~/.npmrc`.
- The site footer links to `github.com/krthr/fanzines.app`, which does not exist; the real
  repo name is `fanzines` (no suffix).

## How fanzines.app works (from the source, github.com/krthr/fanzines)

- **Editor**: Vue 3 + Konva canvas in the browser. You place 8 panels: front cover, pages 1–6,
  back cover. Everything renders client-side; photos are loaded as object URLs in the tab.
- **Imposition**: `inertia/utils/zine_layout.ts` maps each page to a slot in a 4×2 grid on one
  landscape A4 sheet (297 × 210 mm). The top row gets `rotation: 180` (see `IMPOSITION_SLOTS`).
  This is the whole trick: after printing double-sided, folding and cutting the center crease
  yields the 8-page booklet in order.
- **Export**: jsPDF, 300 DPI PDF with cut and fold guides. Also digital PDF and a social
  carousel ZIP export.
- **Backend**: AdonisJS 7 + SQLite (`better-sqlite3`) for accounts and saved zines. Google OAuth
  is optional. Photos for accounts go through AdonisJS Drive: local filesystem (`DRIVE_DISK=fs`)
  or Cloudflare R2 (`r2`). Analytics is PostHog and is off when the token env vars are empty.

## Running it locally (owner's privacy goal: photos stay on his machine)

The code is Apache-2.0, so reuse is allowed. One paywall stands in the way:

1. `npm install` needs an **AdonisJS Plus** registry token for two runtime packages
   (`@adonisplus/persona`, `@adonisplus/permissions`; plus `@adonisplus/flow` as a dev tool).
   The Dockerfile marks the token `required=true`. Plus is a paid personal subscription
   (~$228/year per the pricing data on plus.adonisjs.com).
2. Without the token, `npm ci` fails. There is no anonymous registry access.

Options, ranked:

| Option | Cost | Effort | Privacy |
|--------|------|--------|---------|
| A. Buy AdonisJS Plus, run his app as-is | ~$228/year | low | full, self-hosted |
| B. Fork and strip the @adonisplus packages | free | medium-high | full, self-hosted |
| C. Use the hosted fanzines.app | free (Pro optional) | none | trust the author's claim that images stay in-browser |
| D. Use a free alternative (pdfimpose, AGPL-3.0; Bookbinder JS, MPL-2.0) | free | low | full, but they rearrange an existing PDF, not photos-first |

On option B: GitHub code search shows only 5 files importing `@adonisplus/persona` and 9
importing `@adonisplus/permissions`. The editor and PDF export do not need accounts. Stripping
the auth layer is feasible but touches routes, middleware and Vue components.

Local-run privacy settings (any option that self-hosts):
- `DRIVE_DISK=fs` keeps uploaded photos on his disk (`./storage`).
- Leave all `POSTHOG_*` and `OTEL_*` vars empty to disable analytics and telemetry.
- `GOOGLE_CLIENT_ID=placeholder` disables sign-in; the editor works without an account.
- `MAIL_MAILER=json` keeps "sent" mail local.

## Verdict

**Found.** The article the owner remembered is the 2026-11-19 HN post
[item 50559719](https://news.ycombinator.com/item?id=50559719), for the tool **fanzines.app**
by Wilson Tovar (krthr). It matches every detail: images rotated onto an A4 sheet, double-sided
printing, fold three times, cut with scissors, 8-page booklet. The tool is live at
https://fanzines.app/. The blog posts are gone from krthr.co but archived on the Wayback Machine.
The code is open source under Apache-2.0 at github.com/krthr/fanzines.

## Local fork (option B, built 2026-12-21)

The owner asked for a locally runnable version, marked as a fork. It lives in `fanzines-fork/`
in this monorepo. We are not the author and not affiliated.

Provenance: upstream github.com/krthr/fanzines at commit `95a768600b2faa93cb1cb9eacc89543610a4da1b`
(2026-12-21), Apache-2.0. The nested `.git` was removed; `fanzines-fork/FORK.md` records the
change list, `fanzines-fork/NOTICE` carries the attribution, and `fanzines-fork/README.md`
carries a banner.

Paywall removal (the reason the fork exists):
- `@adonisplus/persona` and `@adonisplus/permissions` are replaced by local stub packages in
  `fanzines-fork/vendor/`, wired with `file:` dependencies. No token, no private registry.
- `@adonisplus/flow` (paid review tooling) and its files are deleted.
- `@adonisjs/bodyparser` 11.1.1 and `@adonisjs/http-server` 9.4.1 are pinned exactly: the
  regenerated lock resolved newer patches, and those answer 400 instead of 422 for a duplicated
  multipart field, which fails two upstream font-upload tests.

Verification on this box (Node v24.20.0, 2026-12-21):

| Check | Result |
| --- | --- |
| `tsc --noEmit` + `vue-tsc` | clean |
| functional suite (`node ace test functional`) | 702/702 passed |
| unit suite (`node ace test unit`) | 210/210 passed |
| browser suite, social auth spec | 11/11 passed |
| browser suite, full | 829/831 in one run; both timeouts pass alone (load flakes) |
| server smoke test | /health, /en, /en/editor, /templates all 200 |

Photo privacy: the guest editor flow stays on this machine. Images become object URLs in the
browser, Konva renders the canvas, jsPDF builds the PDF locally. No photo reaches any server.
Analytics and telemetry are off by default. The browser still loads Google Fonts stylesheets
(upstream behaviour; fonts hold no photos). `fanzines-fork/FORK.md` holds the full posture.

Run it:

```bash
cd fanzines-fork
npm install
cp .env.example .env
node ace generate:key
node ace migration:run
npm run dev
```

Then open http://localhost:3333/en/editor, add the eight images, export the PDF.

## Resume here (2026-12-21, after the maintenance cycle)

State: fork built, verified, and maintained in `fanzines-fork/`. The maintenance cycle
(`/repositoryMaintenanceLikeUpdateDocufixesBaselineUpdate`, owner waivers: no mutation
tests, no Docker, no coverage push) finished with remote SHA `4cc60a4` on origin/master:
Pages build and CodeQL green, open Dependabot alerts 0 (the glob override cleared all
four). Dev server runs from the fork folder (detached, log `/tmp/fanzines-server.log`).

What the cycle changed:
- All 88 manifest entries pinned to exact versions, most moved to registry latest.
  Held below latest: typescript 6.0.3, bodyparser 11.1.1, http-server 9.4.1 (see
  `fanzines-fork/docs/maintenance-deferrals.md`).
- `overrides: { glob: 15.0.9 }` clears four medium Dependabot alerts.
- Root docs moved to `fanzines-fork/docs/`; dead links fixed; README badge row added.

Check commands:

```bash
cd fanzines-fork
node ace test functional     # expect 702/702
node ace test unit           # expect 210/210
node ace test browser        # expect 831/831 (2026-12-21 detached run); flakes appear under load
npm run typecheck            # expect clean
npm run lint                 # expect clean
npm run build                # expect clean
npm run dev                  # http://localhost:3333/en/editor
```

Restart after a machine change: `npm install` (rebuilds better-sqlite3), then the check
commands above. If Playwright reports a missing browser revision: `npx playwright install
chromium`.

Upstream sync (later): clone github.com/krthr/fanzines at a newer commit, diff against
`95a768600b2faa93cb1cb9eacc89543610a4da1b`, re-apply the change list in
`fanzines-fork/FORK.md`, re-run the checks, and update the provenance line there.

Open owner decisions (all recorded in `fanzines-fork/docs/maintenance-deferrals.md`):
release/tag strategy for a folder inside the monorepo (DEF-008), Dependabot config
(DEF-009), Google Fonts external stylesheet removal (DEF-010). None blocks local use.