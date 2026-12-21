# GitHub Issues

Use `gh` from the repository root. Before filing the first issue in a session,
check that `gh repo view --json nameWithOwner` returns `krthr/fanzines`.
If it points elsewhere, confirm the target with the user.

**PRs as a request surface: no.** Triage issues only.

## Working with tickets

- Publish issues and specs with `gh issue create --title "..." --body-file -`.
- Fetch a ticket with `gh issue view <n> --json number,title,body,labels,comments`.
- List open tickets with `gh issue list --state open`. Filter with `--label`.
- Change labels with `gh issue edit <n> --add-label ... --remove-label ...`.
- Link a new sub-issue with `--parent <n>` and blockers with `--blocked-by <n>,<n>`.
  For existing issues, use `gh issue edit` with `--add-sub-issue` on the parent
  or `--add-blocked-by` on the blocked ticket.
- If native links are unavailable, record `Part of #<parent>` and
  `Blocked by: #<n>` at the top of the ticket. All blockers must be closed
  before work starts.
- Post the resolution with `gh issue comment <n> --body-file -` before
  closing with `gh issue close <n>`.

## Wayfinder

Use a `wayfinder:map` issue and one sub-issue per ticket. Label each ticket
`wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, or
`wayfinder:task`. Keep triage labels off maps and their tickets.

In map order, take the first open, unassigned ticket with no open blockers.
Claim it with `gh issue edit <n> --add-assignee @me`. Comment with the answer,
close the ticket, and link the answer under `Decisions so far` on the map.
