# dependabotWarningsAndHintFixing

The record of how the open Dependabot alerts of this repository were fixed. It contains documents only, no code.

**Verdict:** fixed (alerts read 2026-12-08). Five alerts came from the ESLint development dependencies of `ollama_northmini_jumpNRun`. An ESLint update and a new lockfile cleared them.

[plan.md](plan.md) has the alert table, the root cause, the steps, the status and the "Resume here" section.

## Check for new alerts

Run these commands from the repository root. The first one needs the GitHub CLI `gh`, logged in with access to the alerts.

```sh
gh api 'repos/marcelpetrick/codingWithGPT/dependabot/alerts?state=open' --jq '.[].number'
cd ollama_northmini_jumpNRun && npm ci && npm audit && npm run ci
```

If an alert appears, add it to the table in `plan.md`. Then do the plan steps for the affected project.
