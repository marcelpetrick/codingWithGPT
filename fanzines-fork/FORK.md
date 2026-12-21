# Fork notice

This folder is a local fork. We are not the author and we are not affiliated with the author.

- Upstream: https://github.com/krthr/fanzines (author: Wilson Tovar, GitHub `krthr`)
- Upstream license: Apache-2.0 (see `LICENSE`, kept unchanged)
- Upstream commit: `95a768600b2faa93cb1cb9eacc89543610a4da1b` (2026-12-21)
- Live site: https://fanzines.app — do not use it with private photos; this fork exists so photos never leave this machine.

## Why this fork exists

The upstream app needs three packages from the paid AdonisPlus registry (`plus.adonisjs.com`,
personal subscription ~USD 228/year): `@adonisplus/persona`, `@adonisplus/permissions` and
`@adonisplus/flow`. Without a token, `npm install` fails with 401. This fork removes the paid
dependency so the app runs fully offline from local sources.

The intended use: give eight images in the browser editor, render the A4 template, export the
print PDF. Everything in that flow stays on this machine.

## Changes against upstream

| Change                                                                 | Where                                                                                                                                                         | Why                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Local stub package `@adonisplus/permissions`                           | `vendor/adonisplus-permissions/`                                                                                                                              | Replaces the paid package. Implements `withRoles`, `withPermissions`, `definePermissions`, `indexPermissions`, and the client `hasAccess`.                                                                                                 |
| Local stub package `@adonisplus/persona`                               | `vendor/adonisplus-persona/`                                                                                                                                  | Replaces the paid package. Implements the social identity mixin (`resolveSocialIdentity`, `linkSocialIdentity`) against the local `social_identities` table, plus a no-op provider.                                                        |
| `file:` dependencies point at the stubs                                | `package.json`                                                                                                                                                | `@adonisplus/permissions` and `@adonisplus/persona` now resolve to `vendor/`.                                                                                                                                                              |
| Removed `@adonisplus/flow` devDependency                               | `package.json`, `eslint.config.js`                                                                                                                            | Flow is the author's paid review tooling; the app does not need it at runtime.                                                                                                                                                             |
| Deleted flow files                                                     | `scripts/flow_*.ts`, `tests/**/flow_*.spec.ts`, `tests/helpers/*flow*.ts`, `types/flow_review.ts`, `flow.lock`, `.flow/`, `.github/workflows/flow-review.yml` | They import `@adonisplus/flow`, which is not available.                                                                                                                                                                                    |
| Deleted `.npmrc`                                                       | repository root                                                                                                                                               | It pinned the private registry; the stubs make it unnecessary.                                                                                                                                                                             |
| Removed the flow step from `skills:sync`                               | `package.json`                                                                                                                                                | `flow install --yes` no longer exists.                                                                                                                                                                                                     |
| Deleted `package-lock.json`                                            | repository root                                                                                                                                               | The old lock pins private-registry URLs. `npm install` regenerates a clean lock on this machine.                                                                                                                                           |
| Pinned `@adonisjs/bodyparser` 11.1.1 and `@adonisjs/http-server` 9.4.1 | `package.json`                                                                                                                                                | The regenerated lock resolved newer patches. bodyparser 11.1.2 / http-server 9.4.2 answer 400 instead of 422 for a duplicated multipart field, which fails two upstream font-upload tests. Exact pins restore the upstream test behaviour. |
| Removed the nested `.git`                                              | repository root                                                                                                                                               | The fork lives inside the `codingWithGPT` monorepo; provenance is recorded here.                                                                                                                                                           |
| README banner                                                          | `README.md`                                                                                                                                                   | Marks the fork clearly.                                                                                                                                                                                                                    |
| Braces in one README deploy line                                       | `README.md`                                                                                                                                                   | Upstream uses doubled curly braces in a Coolify template; the monorepo Pages build fails on them. The fork uses brackets instead.                                                                                                          |
| `NOTICE` file                                                          | repository root                                                                                                                                               | Apache-2.0 attribution and statement of changes.                                                                                                                                                                                           |
| All dependencies pinned to exact versions                              | `package.json`, `package-lock.json`                                                                                                                           | The maintenance cycle pins every manifest entry to the verified version; reproducibility improves and pinning alone changes nothing else.                                                                                                  |
| `overrides: { glob: 15.0.9 }`                                          | `package.json`                                                                                                                                                | Clears four Dependabot alerts (glob <= 14.0.5 and minimatch <= 11.0.7 ranges) on the one transitive path `@adonisjs/otel` -> otel -> gcp-metadata -> gaxios -> rimraf@5 -> glob.                                                           |
| Root docs moved to `docs/`                                             | `docs/CONTRIBUTING.md`, `docs/CODE_OF_CONDUCT.md`, `docs/GLOSSARY.md`, `docs/SECURITY.md`                                                                     | Repository hygiene: root keeps entry points, manifests, and required license files. All inbound references updated.                                                                                                                        |
| Dead links neutralized                                                 | `README.md`, `docs/editor-saving-research.md`                                                                                                                 | The fork deleted the flow files, and two research-doc paths drifted upstream; links became plain text with an "upstream path drift" note.                                                                                                  |
| Badge row in README                                                    | `README.md`                                                                                                                                                   | Seven static, truthful badges (license, Node, upstream pin, TypeScript, Vue, test count, privacy). Coverage and mutation badges are waived by the owner; see `docs/maintenance-deferrals.md`.                                              |
| Maintenance deferral register                                          | `docs/maintenance-deferrals.md`                                                                                                                               | Records owner waivers (coverage, mutation, Docker), held versions (typescript 6.0.3, bodyparser, http-server), and open owner decisions.                                                                                                   |

Everything else is upstream code, byte-identical to commit `95a7686`.

## How the stubs behave

- Permission keys are flat dotted strings, for example `admin.access`.
- `roles.permissions` (SQLite `text`) stores a JSON array. The stub registers the column with
  `prepare` (array to JSON text on write) and `consume` (JSON text to array on read), so
  `role.permissions` behaves like `string[]`, which matches the generated `database/schema.ts`.
- `hasRole` / `assignRole` / `createAccessFor` use raw SQL against the local SQLite database.
- `resolveSocialIdentity`: a known identity logs in; an email that belongs to an existing user
  without a linked identity returns `link_required`; otherwise the app's `onNewUser` decides.
- `linkSocialIdentity` upserts `social_identities` and joins the caller's transaction when present.
- The persona provider is a no-op. Google sign-in stays inert with the placeholder env values.

## Run it

Requirements: Node.js >= 24 (this box has v24.20.0), npm. No registry token, no account.

```bash
cd fanzines-fork
npm install                # builds better-sqlite3 locally, symlinks the vendor stubs
cp .env.example .env       # defaults are local: SQLite file, fs drive, no analytics
node ace generate:key
node ace migration:run
npm run dev                # dev server with HMR, or: npm run build && npm start
```

Then open http://localhost:3333/en/editor, add your eight images, and export the PDF.
Optional: `node ace users:make-admin <email>` grants the admin role after you create an account.

Tests: `npm test` (functional tests use `./tmp/test.sqlite3`; browser tests need Playwright).
If Playwright reports a missing browser revision, run `npx playwright install chromium` once.

## Verification on this box (2026-12-21, Node v24.20.0)

| Check                                         | Result                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit` + `vue-tsc --noEmit`           | clean                                                                                                                                           |
| functional suite (`node ace test functional`) | 702/702 passed                                                                                                                                  |
| unit suite (`node ace test unit`)             | 210/210 passed                                                                                                                                  |
| browser suite, social auth spec               | 11/11 passed                                                                                                                                    |
| browser suite, full                           | 831/831 passed with playwright 1.66.1 (2026-12-21, maintenance cycle). The earlier 829/831 run had 2 load flakes; a detached full run passed everything. |
| `npm run build` (vite production build)         | clean with the pinned manifest (posthog rollup-plugin 2.0.1, vite 8.4.5)                                                                                |
| server smoke test                             | /health, /en, /en/editor, /templates all 200                                                                                                    |

## Privacy posture of this fork

- The guest editor flow is 100% client-side: images become object URLs, Konva renders the canvas,
  jsPDF builds the PDF in the browser. No photo ever reaches a server, in this fork or upstream.
- SQLite database and uploaded files stay under `./tmp` and `./storage` (gitignored).
- PostHog analytics and OpenTelemetry export are disabled by default (empty env values).
- Google OAuth uses placeholder values, so sign-in is inert.
- One external load remains: the browser fetches Google Fonts stylesheets for the editor
  (upstream behaviour). Fonts contain no photos. To remove this too, delete the stylesheet
  hrefs in `inertia/utils/zine_fonts.ts`; `inertia/css/offline_fonts.css` already exists upstream
  but is not imported anywhere.
- Do not point `DB_DATABASE`, `DRIVE_LOCATION`, PostHog, Polar, or OTEL env values at external
  services without re-checking this file.
