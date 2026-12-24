# Fanzines

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Node >=24](https://img.shields.io/badge/node-%3E%3D24-brightgreen)](package.json)
[![Upstream 95a7686](https://img.shields.io/badge/upstream-95a7686-lightgrey)](FORK.md)
[![TypeScript 6.0.3 pinned](https://img.shields.io/badge/typescript-6.0.3-3178c6)](package.json)
[![Vue 3.5.48](https://img.shields.io/badge/vue-3.5.48-42b883)](package.json)
[![Tests 912 passing (2026-12-21)](https://img.shields.io/badge/tests-912%20passing-2ea44f)](FORK.md)
[![Photos stay local](https://img.shields.io/badge/photos-local%20only-success)](FORK.md)

> **LOCAL FORK — not the author, not affiliated.** This is a local, offline copy of
> [github.com/krthr/fanzines](https://github.com/krthr/fanzines) (Apache-2.0, upstream commit
> `95a7686`) by Wilson Tovar. We removed the paid AdonisPlus registry dependency with local stub
> packages, so it runs without any token. Read [FORK.md](FORK.md) for the change list, run steps,
> and the privacy posture. The author's live site is [fanzines.app](https://fanzines.app).

A browser-based editor for designing, previewing, and exporting foldable 8-page zines on a single A4 sheet — live at [fanzines.app](https://fanzines.app).

![Fanzines editor showing the eight page thumbnails on the left, the active page canvas in the center, and element controls on the right](public/images/editor-shot-en-1200.webp)

## This Fork in Short

Use it to put eight images on one A4 sheet and export a print PDF, without an account. Your photos stay on this machine.

1. Do the [Quick Start](#quick-start).
2. Open <http://localhost:3333/en/editor>, add your images and export the PDF.
3. Print the sheet, then cut and fold it:

<img src="public/images/fold-guide-en.webp" width="480" alt="Line drawing of the folding steps: fold the sheet into eight panels, cut a slit in the middle, open it and fold it into a booklet">

Known limits of the fork:

- The Docker build does not work as it is. The `Dockerfile` still copies `.npmrc`, which the fork deleted, and still needs the `ADONISJS_PLUS_TOKEN` secret.
- The sections on Coolify, PostHog, surveys and Flow reviews describe the upstream production site. You do not need them for local use. The `flow_*` tests named there are deleted.
- The editor loads Google Fonts stylesheets from the internet. See [FORK.md](FORK.md) to remove this.

## What Fanzines Does

- **8-panel single-sheet zine editor** — lay out front cover, pages 1–6, and back cover with photos, text, geometric shapes, and page layout presets.
- **Automatic A4 imposition** — arranges all eight panels on a 297 × 210 mm landscape A4 sheet (including rotating the top row 180°) so they read in order after folding.
- **Print-ready PDF export** — exports a 300 DPI PDF with cut and fold guides straight from the browser.
- **Editing without an account** — download an editable `.fanzine` file before closing the tab. Unsaved changes and Undo history live only in that tab.
- **Optional Google sign-in** — OAuth 2.0 authentication and role-based permissions for account features.
- **Multilingual** — available in Spanish (`/`), English (`/en`), French (`/fr`), and Brazilian Portuguese (`/pt-br`).

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | [AdonisJS 7](https://adonisjs.com/), Lucid ORM + SQLite (`better-sqlite3`), Ally (Google OAuth), Bouncer, Drive, i18n |
| **Frontend** | [Inertia 5](https://inertiajs.com/) + [Vue 3](https://vuejs.org/) (SSR enabled), Vite, [Konva](https://konvajs.org/) (`vue-konva`), [jsPDF](https://github.com/parallax/jsPDF), GSAP |
| **Testing & Quality** | [Japa](https://japa.dev/) (unit, functional, and Playwright browser suites), ESLint, Prettier, TypeScript (`tsc` & `vue-tsc`) |

## Prerequisites

- **Node.js `>= 24.0.0`** (Node 26 is used in CI and Docker; run `nvm use` or `fnm use` to pick up [`.nvmrc`](.nvmrc)).
- **npm** (comes with Node.js).
- **AdonisJS Plus registry token** — *not needed in this fork.* Upstream requires the paid
  `@adonisplus/*` packages from `plus.adonisjs.com`. This fork replaces
  `@adonisplus/persona` and `@adonisplus/permissions` with local stubs in `vendor/` and removes
  `@adonisplus/flow`. See [FORK.md](FORK.md).

## Quick Start

1. **Clone the repository and install dependencies**

   ```bash
   git clone https://github.com/marcelpetrick/codingWithGPT.git
   cd codingWithGPT/fanzines-fork
   npm install
   ```

   If you use an AI coding agent, run `npm run skills:sync` to install the project skills. T3 runs this step automatically when it creates a worktree.

2. **Create your `.env` file and generate an `APP_KEY`**

   ```bash
   cp .env.example .env
   node ace generate:key
   ```

   > You can leave `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set to `placeholder` unless you are testing Google sign-in locally.

3. **Run database migrations and seeders**

   ```bash
   node ace migration:run
   node ace db:seed
   ```

   This creates the local SQLite database at `./tmp/db.sqlite3` and seeds the default `admin` role and its permissions.

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3333](http://localhost:3333) (Spanish, default) or [http://localhost:3333/en](http://localhost:3333/en) (English). The zine editor is at `/editor` (or `/en/editor`).

## Environment Variables

All server-side variables are validated at startup in [`start/env.ts`](start/env.ts).

| Variable | Required | Default / Example | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `development` | `development`, `production`, or `test` |
| `HOST` | Yes | `localhost` | Server bind host |
| `PORT` | Yes | `3333` | Server port |
| `TZ` | No | `UTC` | Process timezone |
| `APP_NAME` | No | `fanzines` | Service name reported to telemetry and logs |
| `APP_VERSION` | No | `0.0.0` | Release version reported to OpenTelemetry and PostHog source maps |
| `APP_ENV` | No | `development` | Deployment environment label (`development`, `staging`, `production`) |
| `LOG_LEVEL` | Yes | `info` | Pino logger level |
| `APP_KEY` | Yes | *(generate via Ace)* | App encryption key (`node ace generate:key`) |
| `APP_URL` | Yes | `http://localhost:3333` | Public base URL (used for OAuth callback URLs) |
| `SESSION_DRIVER` | Yes | `cookie` | `cookie`, `memory`, or `database` |
| `DB_DATABASE` | Yes | `./tmp/db.sqlite3` | Path to the SQLite database file |
| `DRIVE_DISK` | Yes | `fs` | Select `fs` for local storage or `r2` for Cloudflare R2 |
| `DRIVE_LOCATION` | No | `./storage` | Filesystem uploads directory (`/storage` in the Docker image) |
| `R2_ENDPOINT` | For R2 | `https://<account-id>.r2.cloudflarestorage.com` | S3 endpoint for the bucket's jurisdiction, without the bucket name |
| `R2_BUCKET` | For R2 | `fanzines-assets` | Private bucket dedicated to this environment |
| `R2_ACCESS_KEY_ID` | For R2 | *(empty)* | Bucket-scoped S3 access key ID |
| `R2_SECRET_ACCESS_KEY` | For R2 | *(empty)* | Corresponding server-only S3 secret |
| `MAIL_MAILER` | No | `json` | Use `cloudflare` to deliver transactional email |
| `MAIL_FROM_ADDRESS` | No | `notifications@fanzines.app` | Sender on a domain enabled for Cloudflare Email Sending |
| `MAIL_FROM_NAME` | No | `Fanzines` | Sender display name |
| `MAIL_REPLY_TO_ADDRESS` | No | `info@fanzines.app` | Inbox for replies |
| `CLOUDFLARE_ACCOUNT_ID` | For Cloudflare mail | *(empty)* | Account that owns the sending domain |
| `CLOUDFLARE_EMAIL_API_TOKEN` | For Cloudflare mail | *(empty)* | Server-only API token with Email Sending Edit permission |
| `TRUST_CLOUDFLARE_HEADERS` | No | `false` | Use Cloudflare country and visitor IP headers for Pro pricing and checkout. Enable only behind a trusted Cloudflare ingress. |
| `LIMITER_STORE` | No | `database` | Rate-limiter backing store (`database` or `memory`) |
| `GOOGLE_CLIENT_ID` | Yes | `placeholder` | Google OAuth client ID (placeholder works if not testing OAuth) |
| `GOOGLE_CLIENT_SECRET` | Yes | `placeholder` | Google OAuth client secret |
| `POSTHOG_PROJECT_TOKEN` | No | *(empty)* | Optional PostHog project token (`phc_...`); enables client/server analytics, error tracking, and PostHog OTLP export |
| `POSTHOG_HOST` | No | *(empty)* | Optional PostHog ingestion host (e.g. `https://us.i.posthog.com` or `https://eu.i.posthog.com`) |
| `POSTHOG_ENDPOINT_API_KEY` | No | *(empty)* | Server-only API key with `endpoint:read` for guest activity on `/admin` |
| `POSTHOG_SUPPORT_API_KEY` | No | *(empty)* | Server-only personal API key scoped to `ticket:write` for the support project |
| `POSTHOG_SUPPORT_EMAIL_CONFIG_ID` | No | *(empty)* | ID of the verified sender in PostHog Support → Settings → Email channel |
| `POSTHOG_API_KEY` | No | *(empty)* | Build-time PostHog personal API key (`error_tracking:write`) for uploading Vite source maps |
| `POSTHOG_PROJECT_ID` | No | *(empty)* | Numeric project ID for guest activity and support at runtime and Vite source map uploads at build time |
| `OTEL_SAMPLING_RATIO` | No | `1` | OpenTelemetry trace sampling ratio (`0` to `1`) |
| `OTEL_POSTHOG_METRICS_ENABLED` | No | `false` | Set to `true` to also export OpenTelemetry metrics to PostHog |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No | *(empty)* | Optional custom OTLP collector endpoint (overrides PostHog OTLP export) |

To test Google OAuth locally, create an OAuth 2.0 Client ID in Google Cloud Console and add `http://localhost:3333/oauth/google/callback` as an authorized redirect URI.

### Transactional email

[Adonis Mail](https://docs.adonisjs.com/guides/digging-deeper/mail) uses the JSON transport by default. It returns the composed message without delivering it. Keep this setting for local development, tests and PR previews. The [support form](#support-email) continues to use PostHog.

To enable delivery, [onboard the sender domain in Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) and verify its DNS records. Create a dedicated API token scoped to that account with only **Email Sending** → **Edit**. Set `MAIL_MAILER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_EMAIL_API_TOKEN` together in the Coolify runtime environment. Keep the token out of builds and previews.

### Regional Pro pricing

Edit [the Pro catalog](resources/pricing/pro.json) to set both the Pro page and Polar checkout prices. Each market lists uppercase country codes, a currency, and two **integer amounts in Polar minor units**. For example, this entry charges 19,900 COP per year or 59,900 COP for lifetime access.

```json
{ "countries": ["CO"], "currency": "COP", "annual": 1990000, "once": 5990000 }
```

- Add a country to an existing group or create a new market. Each country can appear only once. Remove a country to restore the default price and delete any empty group. Two markets can charge different amounts in the same currency.
- Keep `default.currency` aligned with Polar's default payment currency. Check [Polar's price limits](https://polar.sh/docs/features/fixed-pricing) before publishing. Use cents for USD and centavos for COP. Zero-decimal currencies such as JPY use whole units.
- Enable [Cloudflare IP Geolocation](https://developers.cloudflare.com/network/ip-geolocation/), restrict the origin to trusted Cloudflare traffic, and ensure the proxy preserves `CF-IPCountry` and `CF-Connecting-IP` before setting `TRUST_CLOUDFLARE_HEADERS=true`. Missing or unrecognized countries and disabled header trust use the default price. The interface language only affects formatting.
- The server rereads the file for public page metadata, Pro page visits, new checkouts, `/llms.txt` and `/pricing.md`. Both text documents are publicly cacheable for one hour. For live updates in Docker, mount a directory containing `pro.json` read-only at `/app/resources/pricing` on every instance and replace the file atomically on the host. Otherwise rebuild the image to ship edits. Invalid catalogs block pricing and checkout.
- A changed quote sends the buyer back to review the new price. Existing Polar checkout sessions and subscriptions retain their original terms. Test both product IDs in Polar sandbox before rollout.

### Observability & PostHog

- **Analytics & error tracking**: When `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` are set, the browser SDK uses `localStorage+cookie` persistence and sends requests through `/ingest`. The server also sends analytics and exceptions to PostHog.
- **Session replay and profiles**. The browser requests person profiles for guests and signed-in visitors (`person_profiles: 'always'`). When replay is enabled in PostHog, the SDK records sessions with text and form values masked and images and editor canvases blocked.
- **Editor heatmaps**. PostHog collects heatmap data on the public editor URLs allowed in the project settings (`/editor` and `/*/editor`). The browser also limits element autocapture to clicks on those pages and masks element text and attributes.
- The [support form](#support-email) opens PostHog email tickets. The floating chat widget stays disabled.
- **OpenTelemetry (`@adonisjs/otel`)**: Server-side traces and Pino logs are exported via OTLP to PostHog (`/i/v1/traces` and `/i/v1/logs`) when `POSTHOG_PROJECT_TOKEN` is configured. Set `OTEL_POSTHOG_METRICS_ENABLED=true` to also export metrics, or set `OTEL_EXPORTER_OTLP_ENDPOINT` to send telemetry to a custom OTLP collector instead.
- **Production Vite source maps (optional)**. Coolify passes `POSTHOG_PROJECT_ID`, `POSTHOG_HOST`, `SOURCE_COMMIT` and the build-only `POSTHOG_API_KEY` (a personal key with `error_tracking:write`) as BuildKit secrets. If either the key or project ID is missing, Vite skips source maps.

  The PostHog plugin uploads hidden client and SSR maps and deletes them before serving. The release version comes from `APP_VERSION`, `SOURCE_COMMIT`, or `GIT_SHA`, in that order. To build directly with Docker, run

  ```bash
  DOCKER_BUILDKIT=1 docker build \
    --secret id=ADONISJS_PLUS_TOKEN,env=ADONISJS_PLUS_TOKEN \
    --secret id=POSTHOG_API_KEY,env=POSTHOG_API_KEY \
    --build-arg POSTHOG_PROJECT_ID=12345 \
    --build-arg POSTHOG_HOST=https://us.i.posthog.com \
    --build-arg APP_VERSION=1.0.0 \
    .
  ```

### Guest activity on the admin overview

Set `POSTHOG_HOST`, `POSTHOG_PROJECT_ID` and `POSTHOG_ENDPOINT_API_KEY` in the server runtime. Use a dedicated key restricted to the project with [`endpoint:read` permission](https://posthog.com/docs/endpoints). Keep it out of the browser and the image build. The rest of `/admin` works without these settings.

The [guest activity endpoint](posthog/endpoints/guest_editor_activity_7d.yaml) aggregates the last seven days of editor events on `fanzines.app` with `signed_in=false` at the time of the event. Sessions can include multiple visits. A first edit is recorded once per editor opening, so returning to the same tab in a later session may add no new first edit. Imports count images added, including repeats. Each editable file export contributes separately to the medians. These figures do not measure cloud storage or files kept on a device.

PostHog caches the result for one hour. The page shows the time PostHog last computed it. Check the saved query with `hog endpoints diff posthog/endpoints/guest_editor_activity_7d.yaml` and inspect the six values with `hog endpoints run guest_editor_activity_7d`.

### Support email

1. In the [PostHog Support email channel](https://posthog.com/docs/support/email), connect the sending address, verify the domain and configure inbound forwarding so replies reach the same ticket.
2. Set `POSTHOG_HOST` (for example `https://us.i.posthog.com`), `POSTHOG_PROJECT_ID`, `POSTHOG_SUPPORT_EMAIL_CONFIG_ID` and `POSTHOG_SUPPORT_API_KEY` in the server runtime. Use a dedicated project-scoped personal key with `ticket:write`. Keep it out of the browser and the image build. The previous widget token can be removed.
3. After deployment, submit a test request to a mailbox you control. Check that the ticket is in the email channel, the original text is a private note, a public panel reply arrives by email and replying to that email updates the same ticket. Existing widget tickets keep their original channel.

The [Compose API](https://posthog.com/docs/api/conversations-3) immediately sends a localized acknowledgment to the entered address. Only the selected topic and an opaque request reference appear in the subject. The server attaches the message, optional name, topic, locale, entry point and sign-in status as a [private note](https://posthog.com/docs/api/conversations-2). Signed-in requests use the account ID for the PostHog identity. Guests use a pseudonymous reference. The form never attaches draft data or private URLs.

The form shows success only after both requests succeed. If the note fails, the acknowledgment may already have arrived. The form preserves the message and offers direct email to `info@fanzines.app`. Missing settings also show the direct email option. Requests are limited to five per 15 minutes per account or guest IP and independently per recipient address.

### Creator analytics

The [Creator growth dashboard](https://us.posthog.com/project/809090/dashboard/2496129) filters to `$host = fanzines.app` and excludes internal and test traffic. Set `APP_URL` to each deployment's actual URL. The server uses its host for all PostHog events, including Polar webhooks. Older server events without a host are excluded.

- **Weekly successful creators** counts distinct identities with a successful editor export or publication. Filter `zine_pdf_export_succeeded` to `surface = zine_editor` to exclude home and template downloads. A confirmed blank export inside the editor still has that surface. Use `export_format` to distinguish print, digital and social exports.
- **Activation** starts at `zine_editor_opened`. The first edit and the first edit on a second distinct page each count once per editor opening, even across resets, imports and template changes. Direct background color and texture changes count on the selected page. Applying a style to all pages gives no additional page credit. Loading a draft, applying a template, navigating pages, undo, redo and automatic text height changes do not count as edits. Elapsed time is measured from editor readiness.
- **Account conversion** uses separate guest and account funnels. The anonymous ID survives reloads. Sign-in links it to the account, and logout, session expiry or an account switch resets the previous identity. Retention uses signed-in edits only.
- **Reader conversion** counts reaching the back cover once per reader visit. Remix completion means the editor loaded the document. `zine_created_from_reader` requires a subsequent edit after a reader link or remix. Authors can remix their own work locally. Their previews and remixes are excluded from reader conversions.
- **Pro conversion** follows upgradeable quota failures through the upgrade prompt, Pro page, checkout and confirmed entitlement. The checkout return page alone does not count as payment.

Run `node ace test browser --files=posthog_persistence --browser=chromium` to check browser identity across reloads, Google sign-in, logout and session expiry with local interception. Keep document content, file names, titles and share links out of custom properties.

### Creator surveys

The editor shows one expandable question at a time without taking focus. It waits while a dialog, toast, text edit, drag, save or export is active. Input restarts the quiet period. The first eligible row wins. Any impression ends prompting for the lifetime of the loaded app, including Inertia navigation.

| Priority and PostHog draft | Trigger | Quiet period |
| --- | --- | --- |
| [Free plan limit](https://us.posthog.com/project/809090/surveys/01a26b75-0d22-0000-f48c-9a84bb4f7a68) | An outstanding upgradeable image quota failure | 2 s |
| [Publication plans](https://us.posthog.com/project/809090/surveys/01a26b74-ff59-0000-a10b-e1e1dce6b3a9) | A new live publication, after closing Share. Updates to a live link are excluded. | 2 s |
| [First editor export](https://us.posthog.com/project/809090/surveys/01a26b74-c808-0000-40dd-c01a7fa0c499) | Successful nonblank PDF or social ZIP, after closing the ready dialog. Excludes samples, retries from the dialog and editable project backups. | 2 s |
| [Getting started](https://us.posthog.com/project/809090/surveys/01a26b74-f0b4-0000-0434-fdd51c61881e) | Fresh editor with no first edit. Editing, applying a starter, importing a draft or leaving cancels it. | 3 min |
| [Returning creators](https://us.posthog.com/project/809090/surveys/01a26b75-1a60-0000-4c61-acc921759f83) | First edit on a fresh canvas after choosing New fanzine from a signed-in library with saved work | 45 s |
| [Use case](https://us.posthog.com/project/809090/surveys/01a26b75-2823-0000-65fe-aa05bb873569) | First edit, sampled by a separate 5% PostHog audience flag | 45 s |

**Identity and privacy.** First export means first observed in this loaded app. A library start is a proxy for returning, even if both zines were started today. Survey prompts use the persistent PostHog ID, but the editor keeps its own eligibility state in memory. Reloading or opening another tab resets that state. Signed-in creators use the existing account ID. The one-time PostHog flags check prior responses, dismissals and a 30-day gap since any impression. Flag updates can lag.

The SDK keeps automatic surveys disabled. Capturing survey events through the SDK can write a seen marker to local storage. The app reads running API definitions and sends the [survey event contract](https://posthog.com/docs/surveys/implementing-custom-surveys) through the existing proxy using the [capture API](https://posthog.com/docs/api/capture). Only an explicit answer sends a response. Ratings are numeric, choices use the base label and optional feedback is limited to 400 characters. No draft fields, titles, URLs or automatic text capture are included. A creator can still type private information into an answer. Delivery is best effort, with no offline queue.

**Review and activation**

1. Keep the six API surveys unpublished until approved. Review the single question and inline translations for `en`, `es`, `fr` and `pt-br`, including choice order. Preserve IDs, question types, one-time scheduling, the 30-day gap and the use-case flag. The editor owns triggers. Leave URL, event and selector conditions empty.
2. Run `node ace test browser --files=creator_surveys --browser=chromium` locally. Tests use synthetic definitions, a fake token, an intercepted upstream and a browser clock. Never preview by submitting to the live project.
3. After approval, verify project 809090's survey setting and production configuration. Both `NODE_ENV` and `APP_ENV` must be `production`, with `APP_URL` and the browser on `https://fanzines.app` and the project's existing PostHog token and host configured. Deploy the reviewed code before launching one draft at a time. Verify the running definition and targeting flags, then monitor organic shown, dismissed and sent counts. Stop the survey in PostHog to remove it from new editor loads. Already open editors may retain their loaded definitions.

## Useful Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the AdonisJS + Vite dev server with HMR |
| `npm run build` | Build client/SSR bundles and compile TypeScript to `build/` |
| `npm start` | Start the compiled production server (`bin/server.js`) |
| `npm test` | Run all Japa test suites (`unit`, `functional`, `browser`) |
| `node ace test --suites=unit` | Run fast unit tests (editor math, shapes, layouts, i18n parity) |
| `node ace test --suites=functional` | Run backend functional tests |
| `node ace test --suites=browser` | Run Playwright end-to-end browser tests |
| `npm run lint` | Run ESLint across backend, Vue, and Flow AST rules |
| `npm run format` | Format files with Prettier |
| `npm run typecheck` | Type-check backend (`tsc`) and frontend (`vue-tsc`) |
| `node ace migration:run` | Run pending Lucid database migrations |
| `node ace db:seed` | Seed default roles and permissions |
| `node ace users:make-admin <email>` | Grant the `admin` role to an existing user by email |

> **First time running browser tests?** Install Playwright's Chromium binary once:
>
> ```bash
> npx playwright install chromium
> ```
>
> Tests automatically use [`.env.test`](.env.test) with an isolated SQLite database (`./tmp/test.sqlite3`), isolated storage (`./tmp/test-storage`), and a fake Google OAuth helper (`tests/helpers/fake_google_oauth.ts`).

## Project Structure

```text
.
├── app/
│   ├── abilities/          # Bouncer abilities
│   ├── controllers/        # HTTP & Inertia controllers (sessions, accounts, social auth)
│   ├── exceptions/         # Global exception handler
│   ├── middleware/         # Auth, guest, locale detection, Inertia, Bouncer middleware
│   ├── models/             # Lucid models (User, Role)
│   ├── transformers/       # Data transformers for Inertia props
│   └── values/             # Domain constants (locales, roles, social providers)
├── config/                 # AdonisJS package configs (auth, ally, database, drive, inertia, i18n, vite)
├── database/
│   ├── factories/          # Model factories for tests
│   ├── migrations/         # Lucid schema migrations
│   ├── seeders/            # Database seeders (admin role & permissions)
│   └── schema.ts           # Auto-generated Lucid schema classes
├── inertia/
│   ├── components/         # Vue components (ui/, zine/, auth/, legal/)
│   ├── composables/        # Editor state, drag/drop, image import, PDF export, i18n, analytics
│   ├── css/                # Global styling
│   ├── i18n/               # Client-side ICU message formatter
│   ├── layouts/            # Shared Inertia layouts
│   ├── pages/              # Routed Inertia pages (home, editor, auth/*, legal/*, errors/*)
│   ├── tests/              # Unit tests for editor geometry, shapes, layouts, and i18n
│   ├── types/              # TypeScript types for zine elements and pages
│   └── utils/              # Imposition math, Konva rendering, page layouts, PDF export
├── public/                 # Static assets, localized images, sitemap, robots.txt
├── resources/
│   ├── lang/               # Translation catalogs (es/, en/, fr/, pt-br/)
│   └── views/              # Root Edge layout for Inertia
├── start/                  # Routes, middleware kernel, env validation, permissions
├── tests/
│   ├── browser/            # Playwright browser tests
│   ├── functional/         # Functional backend tests
│   └── helpers/            # Test helpers (e.g. fake Google OAuth)
├── scripts/docker-start.sh # Database check, migrations and HTTP startup
└── Dockerfile              # Coolify production and PR preview image
```

## How the Editor & Imposition Work

An 8-page single-sheet zine is laid out on one landscape A4 sheet (`297 × 210 mm`), divided into 8 panels (`74.25 × 105 mm` each). Inside [`inertia/utils/zine_layout.ts`](inertia/utils/zine_layout.ts), the editor maps each logical page to its physical sheet slot:

```text
┌─────────┬─────────┬─────────┬─────────┐
│ p6 (↺)  │ p5 (↺)  │ p4 (↺)  │ p3 (↺)  │  ← top row prints upside down (180°)
├─────────┼ ─ ─ ─ ─ ┼ ─ ─ ─ ─ ┼─────────┤  ← cut along the center slit only
│  back   │  front  │   p1    │   p2    │  ← bottom row prints upright (0°)
└─────────┴─────────┴─────────┴─────────┘
```

- **State & units**: Elements live in normalized page units (`PAGE_W = 1000`) inside [`inertia/composables/use_zine_store.ts`](inertia/composables/use_zine_store.ts) and convert to millimeters and typographic points for display and export.
- **Rendering & export**: Pages are edited on a Konva canvas (`inertia/components/zine/page_canvas.vue`) and composed onto a 300 DPI A4 sheet PDF via [`inertia/utils/export_pdf.ts`](inertia/utils/export_pdf.ts).

## Localization (i18n)

Supported locales are declared in [`app/values/locales.ts`](app/values/locales.ts):

- `es` (Spanish, default — served at `/`, with `/es/*` redirecting `301` to `/*`)
- `en` (English — served at `/en/*`)
- `fr` (French — served at `/fr/*`)
- `pt-br` (Brazilian Portuguese — served at `/pt-br/*`)

All UI strings live in `resources/lang/<locale>/*.json`. The unit test in [`inertia/tests/i18n.spec.ts`](inertia/tests/i18n.spec.ts) enforces that every locale has the exact same set of translation keys as `es`.

## Browser draft retirement

The first Docker startup with automatic browser saving disabled records a Unix timestamp in `${DB_DATABASE}.browser-drafts-stopped-at` alongside SQLite. Preserve this small file with the database across restarts, upgrades and restores. Docker exports the value as `BROWSER_DRAFTS_STOPPED_AT` in seconds. Outside Docker, set the same timestamp for every production instance. A missing value disables production recovery. Development and test servers simulate a release on boot.

Home and the blank editor announce the same deadline, 30 days after that release. In the original browser, guests can open their old guest draft and verified account owners can open their own. Recovery opens a separate copy in the tab. Use **Save to cloud** or **Download .fanzine** and check the file. The editor never writes back to the original. At the deadline the app stops reading old drafts without deleting browser databases. This does not affect previous published versions.

The offline cache contains the editor and public resources. It cannot restore unsaved work. Only a guest choosing Save or Share through Google creates an IndexedDB snapshot. The tab keeps its random key in session storage. The snapshot can be recovered for up to two hours from creation, even across the browser draft cutoff. Later edits stay in memory until saved.

## Zine image storage

Free accounts have 50 MB of image storage. Pro Annual and Pro Lifetime each include 1 GB. All plans allow any number of cloud fanzines. When storage is full or over the allowance, saves that maintain or reduce image usage still work. See the [release assessment and retention checks](docs/pro-storage-costs.md#release-assessment-for-uncapped-libraries).

Set `DRIVE_DISK=fs` for local uploads, tests and previews.

Each cloud fanzine owns a file for each distinct image. Its editable pages and any retained publication count the image once between them. The account total includes pending uploads, which the library also shows separately. New uploads store one destination file. The account-level record holds image metadata and only has a storage key while a legacy original exists.

### Measuring older previews in the admin catalog

The catalog includes saved and retained publication documents, distinct images, covers and social previews. It shows “At least” if a preview has a key but no recorded size. Run `node ace zines:backfill-preview-sizes` to check missing sizes against the configured Drive disk without writing to the database. This reads object metadata in batches of 100 rows.

Run `node ace zines:backfill-preview-sizes --apply` to fill missing sizes. Each update checks the owner, current object key and missing size again. A changed or removed preview is skipped. Unreadable objects keep their lower bound and the command exits with status 1. Rerunning skips measured previews. This does not change image quotas or fanzine revisions.

### Migrating shared images

Back up SQLite and image storage together. Drain older writers and pruning jobs before enabling new uploads. Older releases expect every metadata row to have an original file. The schema migration makes that key nullable. It leaves all existing files and charges in place. Once metadata-only rows exist, keep the nullable column and use a forward fix.

1. Run `node ace zines:migrate-images` before switching any accounts. The default report is read-only. Each account line gives its ID, current and projected bytes, effective plan limit and whether a pending legacy upload would defer migration. Recheck deferred accounts after the upload finishes or expires. Review the final counts of increases, newly over-limit accounts and failures. A 2 MB image in 30 fanzines can go from 2 MB to 60 MB without edits. Allow space for both generations of files during the transition.
2. Run `node ace zines:migrate-images --apply --user-id=123` for one account. Omit the account flag for all users. The command checks byte counts and SHA-256 digests, then switches both versions and the meter in one transaction per account. A pending legacy reservation, a changed set of images or a failed copy leaves that account on the old meter. Resolve any storage errors, allow pending saves to finish or expire, and rerun. Unattached attempts are uncharged and eligible for normal cleanup. Existing links and edits that keep or reduce usage remain available over the limit.
3. Check editable images, private previews and reader links. After the 24-hour grace period, run `node ace zines:migrate-images --retire` to recheck copies and queue obsolete originals in batches of 100. If a batch fails, earlier batches stay queued. Fix the error and rerun `--retire` to process the remaining originals. The same account flag works here. Early runs skip originals still in grace. Run `node ace zines:prune-assets --dry-run` to check the cleanup totals, then `node ace zines:prune-assets` to delete queued objects and expired orphans. Retry failed deletions with the same pruning command.

Each migration run exits nonzero if any account fails. A failed account does not stop other accounts from migrating. The command never changes publication status or deletes saved pages.

### Private object storage

For production, set `DRIVE_DISK=r2` and all four `R2_*` variables. Use an HTTPS endpoint and a private bucket with [R2 credentials](https://developers.cloudflare.com/r2/api/tokens/) scoped to **Object Read & Write** on that bucket. Adonis checks access to the draft or published snapshot and issues [Drive signed URLs](https://docs.adonisjs.com/guides/digging-deeper/drive#signed-urls). The editor, library, reader and admin preview load images directly from R2. Page links use the same signature within each five-minute window, so repeat visits can reuse the browser’s private cache. They expire 10–15 minutes after issue. Anyone holding a link can read the image until expiry, even after unpublishing or moderation. Keep signed URLs out of logs, analytics and saved documents.

Stable image paths remain available for social cards, older clients and retries after a link expires. Adonis checks access again and redirects to an R2 URL valid for one minute. Keep these redirects and pages containing signed URLs out of shared caches. Only the local filesystem disk streams images through Adonis.

Before rollout, allow browser reads from the exact production origin in the [R2 bucket CORS policy](https://developers.cloudflare.com/r2/buckets/cors/). Merge this rule with any existing rules in the dashboard.

```json
[
  {
    "AllowedOrigins": ["https://fanzines.app"],
    "AllowedMethods": ["GET"]
  }
]
```

With a cold browser cache, open a saved draft and a published zine. Verify that image downloads come from the R2 S3 endpoint and that the exported PDF and editable backup include the images. Check for `Cache-Control: private, max-age=300` on direct image responses and confirm a repeat visit within the same five-minute window reuses cached images. Canvas rendering and export require working CORS even when a link is refreshed.

Changing disks does not copy files. Keep the original upload volume for rollback. Once R2 has accepted writes, pause writes and pruning and reconcile the volume with the current database and R2 before switching back to `fs`.

## Automated Flow reviews

The `Flow review workflow` (upstream only; removed from this fork) reviews each ready, same-repository PR to `main` by an owner, member or collaborator when it opens, reopens, becomes ready or receives a push. A new push cancels the previous run. The repository's Actions policy must allow `pull_request_target` for this workflow and the triggering actor. Forks and drafts skip review.

OpenCode uses `opencode/deepseek-v4.1-flash-free` for all automated reviews, including the Ponytail lens and thread rechecks. [OpenCode offers this model for a limited time](https://opencode.ai/docs/console/models/). The workflow has no paid fallback. If the free endpoint becomes unavailable, the review fails without publishing.

To associate reviews with an OpenCode workspace, save a [Models only service account key](https://opencode.ai/docs/console/api/) as the repository Actions secret `OPENCODE_API_KEY`. Only the model step receives it. Without the secret, OpenCode uses anonymous access to the free model.

OpenCode runs `flow-code-review` on opening, reopening or marking a PR ready. On later pushes, `flow-code-re-review` reviews changes since the last successful publication. The bot stores the full head, base and workflow commit IDs in its summary. A missing or incompatible summary, a change to the base or workflow revision, a different merge base or rewritten history triggers a full review. Failed publication leaves the previous starting point intact.

All three jobs check out the trusted commit that supplied the workflow (`github.workflow_sha`), keeping the scripts and review rules (upstream only) in sync. The reviewer gets plain PR source, translations and patches, plus the trusted glossary, package manifest and deployment context. It has no shell access and can write only its JSON report. Local Codex settings stay unchanged.

The Ponytail lens (upstream only) runs `ponytail-review` independently on the application code, scripts and tests in the same review. It traces callers and checks correctness, safety, behavior under load, test gaps, performance and unnecessary complexity. CI restores only this extra skill from the trusted [skills lockfile](skills-lock.json).

Ponytail needs a coverage entry for each assigned file, including deletions. Flow combines duplicate findings into one comment and credits each lens. The combined review uses the existing severity rules, ten-finding limit, HTML report and thread resolution process.

The publisher independently checks coverage and line ranges before posting an advisory GitHub review. On follow-up pushes, inline findings must fall on lines added in both the update and the full PR diff. Inline comments explain the impact and fix and include an applicable suggestion when available. A finding with the same normalized problem on the same file and current line keeps its existing thread. The publisher updates one conversation summary with the review scope, totals for that scope, the last successfully reviewed commit and a link to the reports.

On later pushes, the reviewer rechecks eligible open threads against the current source, even if a fix landed in a different file. OpenCode skips a run only when there are no new checks or eligible rechecks. A finding disappearing or moving to a different line is insufficient to resolve it. If the reviewer cannot read the full earlier finding or hunk, it leaves the thread open and records the reason in the recheck log. The current review can still publish. Threads with human replies, uncertain results or files outside the full PR text review also stay open.

When the publisher selects fixes, the `resolve` job rechecks the live threads and PR head, replies with the reviewed commit and reason, then resolves each thread. If GitHub allows resolution but blocks replies, the job resolves the thread and logs a warning. The job reports success only when GitHub's `resolveReviewThread` mutation confirms `isResolved`. The [permission flag can be false for Actions tokens](https://github.com/alibaba/open-code-review/blob/main/examples/github_actions/README.md#L419-L420) even when resolution succeeds.

After a workflow change lands on `main`, trigger a fresh review by marking a draft ready or pushing a commit. Rerunning an existing run keeps its original workflow revision.

For binary changes, Flow reviews Git patch metadata and references in the code. The PR summary discloses this limit. Every planned check still needs a coverage entry. Missing coverage, invalid locations and unresolved review errors stop publication.

The publish job prints coverage, findings, suggested fixes and review notes in the Actions log. When coverage and locations are valid, it also renders an HTML report, even if a review error prevents posting to the PR. Download the JSON and HTML artifacts from the run within seven days. They can contain source excerpts.

Use the existing `ADONISJS_PLUS_TOKEN` for the registry. The model receives no GitHub token. The publisher has `pull-requests: write` and read-only access to repository contents. Only `resolve` also grants `contents: write` to the built-in token because [GitHub can deny thread resolution with PR write access alone](https://github.com/orgs/community/discussions/204269). This job receives selected thread IDs and reasons as data, checks out only the workflow revision's Node version and publisher script, and installs no project dependencies.

Each review attempt uses an isolated OpenCode home. The Actions summary and the `flow-usage-<attempt>` JSON artifact record model steps, subagents, token categories and estimated USD. A reported zero cost appears as `$0.0000`. Missing cost data appears as `unavailable`. The workflow collects usage even when the model step fails. A canceled or interrupted run may have partial totals. The usage artifact lasts 30 days and contains no prompts, tool output or code.

Run `node ace test functional --files=flow_review --files=flow_publish --files=flow_usage` for local checks with temporary Git history, synthetic findings and a local GitHub API fake.

## Coolify deployments

Push production changes to GitHub `main` or open a pull request. After the checks, sharded browser tests, and build pass, [GitHub Actions CI](.github/workflows/ci.yml) triggers Coolify (`x3fjwzfnu1gglkr8tie0yteb`) via API—deploying production on `main` or creating/updating a PR preview on same-repo pull requests—and polls `GET /api/v1/deployments/{uuid}` until the rollout finishes. Closing a pull request tears down its preview via API. Keep Git auto-deploy and automatic webhook PR previews disabled on the Coolify resource so deploys only run after CI passes.

Store the production app's Coolify API token (`read`, `write`, `deploy`, and `delete` permissions) in the GitHub Actions repository secret `COOLIFY_TOKEN`. Keep the existing Docker volumes `x3fjwzfnu1gglkr8tie0yteb_sqlite-data` and `x3fjwzfnu1gglkr8tie0yteb_storage-data`. Never remove these volumes when modifying or retiring Coolify apps.

Use the **Dockerfile** build pack with base directory `/`, file `/Dockerfile` and internal port `3333`. Leave host port mappings and fixed container names empty. Route both HTTPS domains to the app and redirect www to `https://fanzines.app`.

- Enable Docker BuildKit secrets and make the source commit available during build. Let Coolify supply `SOURCE_COMMIT` automatically. Set `ADONISJS_PLUS_TOKEN` for builds only, including previews. See the source map settings above. Keep application credentials runtime-only.
- Set `APP_KEY` to the existing signing key for each environment. Configure Google OAuth in both environments. Production uses `APP_ENV=production` and `APP_URL=https://fanzines.app`.
- Use the preview URL template `fanzines-pr-[pr_id].fanzines.app` (upstream writes this with doubled curly braces; the fork uses brackets so the monorepo Pages build does not break) and `APP_URL=$COOLIFY_URL` with interpolation enabled. Each preview needs a single URL.
- Reuse the exact existing volume names from Coolify. They end in `_sqlite-data` at `/data` and `_storage-data` at `/storage`. Enable the PR suffix on both. Only register the two base volumes. Coolify appends `-pr-<number>` for each preview.
- Production uses `DRIVE_DISK=r2`, the R2 credentials and `REQUIRE_EXISTING_DB=true`. By default startup stops if `/data/db.sqlite3` is missing or empty. Only `false` or `0` allows a fresh database. Previews use `DRIVE_DISK=fs` and `REQUIRE_EXISTING_DB=false` so they can initialize their own databases. The production storage volume remains available for rollback.

The [startup script](scripts/docker-start.sh) runs migrations before listening and passes termination signals directly to Node. The image probes `/health` every five seconds. Leave the dashboard health check disabled to use the image check. Keep one replica on the same host and make migrations compatible with the previous release during rolling updates. Check the deployment log for a healthy replacement before the old container stops. If startup fails, check the volume names and database path before retrying.

For the first deployment of permanent unpublishing, drain the previous container before sending traffic to the new one. The migration keeps every existing snapshot. Once a creator unpublishes, the older release cannot read the empty publication document when deleting or republishing. Keep the nullable column and use a forward fix if rollback would require restoring discarded pages.

The previous-version migration marks the exact revision of each unpublished snapshot that still has pages and no moderation details. Older moderator restorations cleared those details, so the database cannot distinguish those copies from links disabled by their creators. Both remain private and count toward image storage. The owner can explicitly confirm removal in Share. A later takedown, restoration or republication changes the revision and invalidates the mark. The migration itself removes nothing.

### First production deployment of private cloud fonts

Schedule a maintenance window **before merging** the release containing `1797817661563_create_zine_fonts_table`. The unique index on `zines(user_id, id)` enforces ownership of draft fonts. SQLite holds its writer lock while scanning existing drafts, which can exceed the five-second write timeout.

1. Rehearse the migration on a restorable copy of the database to size the window. Confirm the production backup and the existing `/data` mount.
2. Before the automatic production rollout starts, put the app behind a maintenance response, pause pruning and other database jobs, and drain in-flight requests to the old container. Even read requests can write rate limits.
3. With writers paused, run `node ace.js migration:run --force` once from the reviewed release image with the production runtime settings and existing database volume mounted at `/data`. Verify `node ace.js migration:status` shows the migration as completed. On a populated database, normal production startup stops before running this pending migration. Keep `REQUIRE_EXISTING_DB=true`.
4. Start the new release and verify `/health`. Confirm that all old containers have stopped before restoring traffic and jobs. The old release cannot read version 2 drafts. If startup fails, the previous release can resume before any new-format drafts are saved. Keep the new tables and index in place. Subsequent deployments and isolated previews still migrate automatically.

## Contributing

Contributions — including translations, bug fixes, editor improvements, tests, and documentation — are welcome! Read [`CONTRIBUTING.md`](docs/CONTRIBUTING.md) for development guidelines, testing instructions, and PR conventions.

Please also review our [`CODE_OF_CONDUCT.md`](docs/CODE_OF_CONDUCT.md) and [`SECURITY.md`](docs/SECURITY.md).

## Credits

Created and maintained by [Wilson Tovar](https://krthr.co).
