# Maintenance

This file records the security and dependency state of the codingWithGPT repository. Update it after
each check. Put the newest result first and add one line to the log at the end.

## Current verdict (2026-12-25)

- **No fixable vulnerability.** GitHub shows 12 open Dependabot alerts. All are the Pillow advisory about `ImageMath` (CWG-10).
- **All compatible updates are in place.** This check compared 195 exact pins with PyPI, npm and crates.io.
- `face_recognition` had no release for almost seven years, then got four in three days. A review of all source changes from 1.3.0 to 1.4.4 found no harmful code.
- `fanzines-fork` passed lint, type check, build, 210 unit tests and 702 functional tests after its updates.
- All 1281 relative Markdown links work. All 27 Mermaid diagrams render.
- **Coverage and mutation gates cover only some projects** (CWG-13).

## Prior verdict (2026-12-24)

- **No fixable vulnerability.** GitHub shows 5 open Dependabot alerts. All are one Pillow advisory about `ImageMath`. No patched Pillow release exists, and no Python file in this repository uses `ImageMath`. New Pillow pins can add more alerts of the same type.
- `npm audit` and `cargo audit` find nothing.
- **Python pins are complete.** 141 requirement lines have an exact version. Only 3 lines in `llm_swebench_benchmark`, a frozen benchmark, do not.
- Every project directory has a current README, and the root README has an index.
- An [independent review](review_20261224.md) of the code changes found 20 defects. All are fixed.

### Versions held back

| Project | Pin | Reason |
| --- | --- | --- |
| Six PyQt5 projects | PyQt5 5.15.11 | 5.15.12 with Qt 5.15.19 crashes in `QApplication` on Python 3.13 and 3.14. |
| `geoLocViz` | matplotlib 3.10.9 | basemap 2.0.0 needs matplotlib below 3.11 and Python below 3.14. |
| `youtubePlayer` | moviepy 1.0.3 | The code imports `moviepy.editor`, which 2.x removed. |
| `azureDevOpsTools` | azure-devops 7.1.0b4 | The code needs an API module that no stable release has. |
| `fanzines-fork` | @adonisjs/bodyparser 11.1.1, @adonisjs/http-server 9.4.1 | The newer patches fail two upstream font-upload tests. |
| `fanzines-fork` | TypeScript 6.0.3, Fontsource 5.3.x | New major versions (CWG-11, CWG-12). |

Four projects now use `pygame-ce`, because `pygame` 2.6.1 has no wheel for Python 3.14.

### Local verification

| Project | Result |
| --- | --- |
| LinkedIn Reply Assistant | Full pipeline with end-to-end and Docker stages passed. |
| MR Review Analytics | Full pipeline passed with 291 tests, 99.14% coverage and mutation score 0.861. |
| rstop | Full pipeline and cargo audit passed after the lockfile update. |
| Magnitude, Reply Desk, Recreate 101, Boldemort, slide extractor | Full local pipelines passed. |
| Jump n Run, hex comparison, swear stats, MR resolver, geoLocViz | Test suites passed with the new pins. |
| `minimalLvglProject` | Built and started with a dummy display. |
| Face filter | dlib built on Python 3.14, and the encoder ran. |

Not run: tools that need a live account, a private server, special hardware or model inference. This includes the GitLab and Azure tools on a real server, real LinkedIn or Garmin logins, YOLOv5, Whisper, Vosk and diffusers.

## Prior verdict (2026-12-14)

- GitHub reported **0 open, 75 fixed, and 0 dismissed** Dependabot alerts. No dependency pull requests or related open issues were found.
- Updated package or image dependencies in 21 projects. Updated actions in the Kolibri, Recreate 101, Magnitude, and Reply Desk workflows.
- Both npm audits and the Rust audit passed. PyPI listed no active advisories for the 85 installed distribution versions checked.
- The previous Dependabot minimatch job failed to select a patched version. The current game lockfile resolves minimatch 11.0.12 and cross-spawn 7.1.2.
- The local documentation check found no missing relative paths across 556 Markdown files. Mermaid rendered all 27 diagrams.
- See [maintenance deferrals](maintenance-deferrals.md) for the remaining dependency work and verification limits.

### Local verification of 2026-12-14

| Project | Result |
| --- | --- |
| Kolibri Q3 | Fixed the v4 runner adaptation. All 55 tests passed. The Python 3.12.16 container served the dashboard. |
| Jump n Run and invitation cleanup | Game lint, type check, nine tests, and build passed. Playwright launched Chromium and loaded a local test page. |
| Recreate 101 | All 30 tests passed in the existing pipeline. |
| Four GitLab tools | Local API runs passed. The resolver and job overview also passed 53 and 10 unit tests. |
| HTTP image demo | Flask accepted a test image. The sender passed with a stub HTTP client. NumPy 2.4.6 preserves Python 3.11 support. |
| Magnitude and Reply Desk | The local pipelines passed with 47 and 48 tests. The Magnitude CI repair gives the fake engines equal clock steps. |
| rstop | The local pipeline, 108 tests, Cargo audit, and optimized locked build passed. One manual screen-dump test stayed ignored. |
| Slide extractor | All 57 tests passed. The synthetic video produced two slides. |
| Hex comparison and swear stats | The suites passed with seven and six tests. |
| Hackerman GUI | The replacement SDK and GPT-5.6 Sol request passed against a local API fixture. The footer now shows the model in place of the old cost estimate. |
| AWS quiz, GPX, certificate, directory tree, speed test, and image viewer | Local smoke checks passed using a quiz answer, GPX file, PDF output, treemap, HTTP fixture, and Qt image navigation. |

The five workflow badges and the license badge in the root README returned SVG images. Actionlint passed on all workflows.

## Prior verdict (2026-12-10)

- **No known vulnerabilities.** GitHub shows 0 open Dependabot alerts. `npm audit` and `cargo audit`
  find nothing.
- **Dependabot is half set up.** Alerts and security updates work. Version updates are not set up,
  because the repository has no `.github/dependabot.yml`.
- **Python pins are the main gap.** 60 of 151 Python dependency lines have no version. 32 of the 76
  exact pins are behind PyPI.

## Check of 2026-12-10

All checks were read-only. Nothing was changed.

### GitHub security settings

| Setting | State | Note |
| --- | --- | --- |
| Dependabot alerts | on | 0 open, 75 fixed, 0 dismissed. The last fixes were on 2026-12-08 (cross-spawn, minimatch). |
| Dependabot security updates | on | Dependabot opens a fix PR when an alert has a patched version. |
| Secret scanning | on | |
| Version updates (`.github/dependabot.yml`) | **missing** | Nothing reports a package that falls behind without an advisory. |
| Dependency graph | on | 609 packages: 229 Cargo, 200 npm, 169 PyPI, 10 GitHub Actions, 1 other. |

### Vulnerability scans

| Scope | Tool | Result |
| --- | --- | --- |
| Whole repository | GitHub Dependabot alerts | 0 open |
| `ollama_northmini_jumpNRun` | `npm audit --package-lock-only` | 0 |
| `playwright_linkedin_request_withdrawal` | `npm audit --package-lock-only` | 0 |
| `20261209_Rust_Qwen4_test` (rstop) | `cargo audit` | 0 |

Alerts cannot check a requirement line without a version. A clean alert list therefore does not
cover the 60 Python lines without a version.

### Outdated dependencies

#### Python (47 `requirements*.txt`, 8 `pyproject.toml`)

| Measure | Count |
| --- | --- |
| Dependency lines | 151 |
| Exact pins (`==`) | 76 |
| Ranges (`>=`, `~=`, and similar) | 15 |
| No version | 60 |
| Exact pins behind PyPI | 32, in 12 projects |

Exact pins behind PyPI, by project: `linkedinMessagingReplyApp` 6,
`20261126_MR_reviewFeedbackEvaluation` 5, `GitLab_MR_comment_resolver` 4, `Gitlab_JobOverview` 4,
`linkedinMessagingAutomation` 3, `hackermanGui` 2, `httpRequestSenderAndReceiverTest` 2,
`20261129_magnitudeVersusOllama` 2, `meeting_recording_to_ppt` 1, `simpleImageViewer` 1,
`hexactlyDifferent` 1, `swearWordInAgenticSessions` 1.

A major version behind:

| Project | Package | Pinned | Latest |
| --- | --- | --- | --- |
| `GitLab_MR_comment_resolver` | python-gitlab | 8.6.0 | 9.0.1 |
| `Gitlab_JobOverview` | python-gitlab | 8.6.0 | 9.0.1 |
| `httpRequestSenderAndReceiverTest` | numpy | 1.24.3 | 2.5.5 |

Lines without a version, most first: `icecreamPriceMapping` 7, `azureDevOpsTools` 5,
`faceRecognitionForFolder` 5, `geoLocViz` 3, `jpg2printablePDF` 3,
`rsthtech_RSH_A13_5_programmableUsbHub` 3, `AnswerGeist` 2, `Gitlab_Burndown` 2, `cutePrinter` 2,
`kug_checker` 2, `linkedin_API_test` 2, `llm_swebench_benchmark` 2, and smaller counts in other projects.

#### npm

| Project | Package | Current | Latest |
| --- | --- | --- | --- |
| `ollama_northmini_jumpNRun` | jsdom | 30.1.3 | 31.1.0 (major) |
| `ollama_northmini_jumpNRun` | vite | 8.3.5 | 8.4.2 |
| `ollama_northmini_jumpNRun` | vitest | 5.1.0 | 5.1.2 |
| `ollama_northmini_jumpNRun` | prettier | 3.9.10 | 3.10.2 |
| `ollama_northmini_jumpNRun` | globals | 17.14.0 | 17.15.0 |
| `ollama_northmini_jumpNRun` | @types/node | 26.6.6 | 26.6.12 |
| `playwright_linkedin_request_withdrawal` | playwright | ^1.58.2 (range) | 1.65.2 |

#### Cargo

All crates in the four `Cargo.toml` files are current. Only `20261209_Rust_Qwen4_test` tracks a
`Cargo.lock`. The three `ollamaClaudeCode_v4_tielCoder/fixtures/rs*` crates are test fixtures without
a lock file.

#### GitHub Actions (`.github/workflows/`)

| Workflow | Action | Used | Latest |
| --- | --- | --- | --- |
| `kolibri-q3.yml` | actions/checkout | SHA of v4.2.2 | v7.0.1 |
| `kolibri-q3.yml` | actions/setup-python | SHA of v5.6.0 | v7.1.0 |
| `recreate-101.yml` | actions/checkout | v4 | v7.0.1 |
| `recreate-101.yml` | actions/setup-node | v4 | v7.2.0 |
| 3 workflows | astral-sh/setup-uv | v10.3.2 | v10.4.2 |
| 1 workflow | astral-sh/setup-uv | v10.3.3 | v10.4.2 |
| 1 workflow | actions/upload-artifact | v7.0.1 | v7.0.2 |

The other actions are current (`checkout` v7.0.1 seven times, `upload-artifact` v7.0.2 four times).
`dtolnay/rust-toolchain@stable` follows its branch.

#### Docker base images

| Dockerfile | Image | Latest patch |
| --- | --- | --- |
| `linkedinMessagingReplyApp/Dockerfile` | python:3.14.10-slim-trixie | 3.14.11 |
| `ollamaClaudeCode_v4_tielCoder/sandbox/Dockerfile` | python:3.14.7-slim-trixie | 3.14.11 |
| `ollamaClaudeCode_v5_kolibri_tests/Dockerfile` | python:3.12.12-slim-bookworm (digest pinned) | 3.12.16 |

## Suggestions

Do them in this order. Each step is one atomic commit, with a test run of the affected project.

1. **Add `.github/dependabot.yml` for version updates.** Start with the parts that have CI or a lock
   file, because only those give a clear signal. Use weekly checks, groups, and a low PR limit, so
   the many projects do not flood the PR list. A first version:

   ```yaml
   version: 2
   updates:
     - package-ecosystem: github-actions
       directory: /
       schedule: { interval: weekly }
     - package-ecosystem: npm
       directories: [/ollama_northmini_jumpNRun, /playwright_linkedin_request_withdrawal]
       schedule: { interval: weekly }
       groups: { npm-minor-patch: { update-types: [minor, patch] } }
       open-pull-requests-limit: 3
     - package-ecosystem: cargo
       directory: /20261209_Rust_Qwen4_test
       schedule: { interval: weekly }
     - package-ecosystem: docker
       directories:
         - /linkedinMessagingReplyApp
         - /ollamaClaudeCode_v4_tielCoder/sandbox
         - /ollamaClaudeCode_v5_kolibri_tests
       schedule: { interval: monthly }
     - package-ecosystem: pip
       directories: [/linkedinMessagingReplyApp, /20261126_MR_reviewFeedbackEvaluation]
       schedule: { interval: weekly }
       groups: { pip-minor-patch: { update-types: [minor, patch] } }
       open-pull-requests-limit: 3
   ```

   Add more pip directories only for projects that are still in use and have exact pins.
2. **Update the GitHub Actions.** Move `kolibri-q3.yml` to the v7 releases of `checkout` and
   `setup-python`, and keep the SHA pins with a version comment. Move `recreate-101.yml` to
   `checkout` v7 and `setup-node` v7. Raise `setup-uv` to v10.4.2 and `upload-artifact` to v7.0.2.
3. **Pin the Python projects that are still in use.** Write exact versions (`==`) from a working
   environment, so that the alerts can check them. Start with the projects that have a workflow or a
   Dockerfile. Mark finished demo projects as archived in their README instead of pinning them.
4. **Update the three major-version gaps one at a time:** python-gitlab 9 in the two GitLab tools, and
   numpy 2 in `httpRequestSenderAndReceiverTest`. Run each tool against a real case before the commit,
   because these majors change APIs.
5. **Update the npm projects.** Use `/updateDependencies` in `ollama_northmini_jumpNRun` (jsdom 31 is
   a major). Pin playwright exactly in `playwright_linkedin_request_withdrawal`.
6. **Raise the Docker images to the latest patch.** Keep the digest pin in
   `ollamaClaudeCode_v5_kolibri_tests` and update the digest with the tag.

## Cleanup of 2026-12-10

The cleanup freed 4.9 GB on `/home` and made the checkout 2.5 GB instead of 7.5 GB. Only output that can
be rebuilt was removed.

| Removed | Size | How to rebuild |
| --- | --- | --- |
| `20261209_Rust_Qwen4_test/target/` | 2.5 GB | `cargo build` (the installed `~/.local/bin/rstop` is a separate copy) |
| `bonsaiTestrun/runtime/` (llama.cpp fork clone and CUDA build of 2026-07-14) | 1.0 GB | Clone `PrismML-Eng/llama.cpp`, check out `62061f9`, then run `scripts/build-llama.sh` |
| `cmakeFetchContentVersusGitSubmodule/build/` | 726 MB | CMake configure and build |
| `minimalLvglProject/build/` | 382 MB | CMake configure and build |
| `20261126_MR_reviewFeedbackEvaluation/.venv/` | 297 MB | `uv sync` |
| `ollama_northmini_jumpNRun/node_modules/`, `dist/` | 123 MB | `npm ci`, `npm run build` |
| `20261209_Rust_Qwen4_test/mutants.out.old/` | 39 MB | Older mutation run; `mutants.out/` keeps the latest |
| `__pycache__/`, `.mypy_cache/`, `.ruff_cache/`, `.pytest_cache/`, `htmlcov/`, `.coverage` | about 9 MB | Created by the next test run |
| Two stale worktree entries (`/tmp/coding-linkedin-security`, `/tmp/codingWithGPT-pr31`) | 0 | Their folders were already gone; the branch stays |

Kept on purpose:

- `20261126_MR_reviewFeedbackEvaluation/out/` (1.1 GB): results of real evaluation runs. A new run
  costs hours of box time. Remove `out/real` only when its results are no longer needed.
- `20261209_Rust_Qwen4_test/mutants.out/` (40 MB): the latest mutation run, which the review document uses.
- `ollamaClaudeCode_v4_tielCoder/results/*.log`: benchmark logs.
- `ollama_ornith_restore.md`: excluded on purpose in `.git/info/exclude`.

## How to repeat the check

Run these commands from the repository root.

1. Show the security settings:
   `gh api repos/:owner/:repo --jq '.security_and_analysis'`
2. Count the open Dependabot alerts:
   `gh api "repos/:owner/:repo/dependabot/alerts?state=open&per_page=100" --paginate -q length`
3. Check that the version-update file exists: `ls .github/dependabot.yml`
4. Audit each npm project: `(cd <project> && npm audit --package-lock-only)`
5. Audit the Rust project: `cargo audit -f 20261209_Rust_Qwen4_test/Cargo.lock`
6. List the action versions: `grep -hoE "uses: [^ ]+@[^ ]+" .github/workflows/*.yml | sort | uniq -c`
7. For Python, compare each exact pin with `https://pypi.org/pypi/<package>/json` (`.info.version`).
   Count the lines without a version.

## Related reports

- [DEPENDENCY_REVIEW_2026-10-12.md](DEPENDENCY_REVIEW_2026-10-12.md): dependency review across all repositories.
- [DEPENDABOT_REMEDIATION_2026-10-21.md](DEPENDABOT_REMEDIATION_2026-10-21.md): alert fixes of October.
- [GITHUB_SECURITY_REVIEW.md](GITHUB_SECURITY_REVIEW.md): GitHub security settings review.
- [REPOSITORY_OPEN_ITEMS.md](REPOSITORY_OPEN_ITEMS.md): open items across repositories.

## Log

| Date | Check or change | Result |
| --- | --- | --- |
| 2026-12-10 | Read-only check: alerts, settings, Python, npm, Cargo, Actions, Docker | 0 vulnerabilities; no `dependabot.yml`; 32 Python pins and 6 npm packages behind; 4 actions and 3 images behind |
| 2026-12-10 | Cleanup of rebuildable output, environments and caches | 4.9 GB freed; repository 7.5 GB → 2.5 GB |
| 2026-12-14 | Alert, dependency, and document maintenance | 0 open alerts. Updated dependencies in 21 projects and verified the affected local checks. |
| 2026-12-24 | README round, code fixes, exact pins and updates in all active projects, independent review | 5 alerts without a patch (Pillow `ImageMath`); 20 review findings fixed |
| 2026-12-25 | Delta check: pins, alerts, links, diagrams, cleanup | 12 alerts without a patch (Pillow `ImageMath`). Updated 3 projects. |
