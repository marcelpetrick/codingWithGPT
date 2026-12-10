# Maintenance deferrals register

One entry per deferred gate, dependency or warning. Each entry: stable ID, what,
evidence, impact, alternatives, decision, status, next review.

## DEF-001: Branch-coverage gate pinned at the measured floor, not 99%

- Affected: branch coverage gate in `localPipeline.sh` (CI: rstop.yml).
- Requested standard: the maintenance workflow asks for >= 99% line and branch
  coverage, enforced in CI on every push.
- Measured: 2026-12-10, CI run 48559170817 (commit 8b3f6c5): lines 98.95%,
  functions 98.66%, branches 86.84%. After the selftest restructure, CI run
  48562235119 (commit 9c319fb): lines 99.10%, functions 98.67%, branches
  85.78%. Local (owner machine): lines 99.40%, functions 99.00%, branches
  87.07%. The line gate passes on CI; the branch floor is pinned at 85%.
- Blocker: 13 uncovered branch directions and 8 uncovered lines live in code
  that reads real hardware: the sysinfo GPU enumeration closure, thermal
  sensors, the battery capacity read and the "no /proc" guards. GitHub CI
  runners have no GPU, no battery and no thermal zones, so those directions can
  never be taken there. sysinfo types are concrete, so tests cannot inject them.
- Impact: the CI branch number plateaus near 86-88%; a 99% branch gate would
  keep CI red forever. Line coverage on CI plateaus near 98.95% for the same
  reason; on the owner machine the 99% line floor is met (99.40%).
- Alternatives: (a) pin the gate at the measured CI floor (chosen); (b) run CI
  on hardware with GPU, battery and sensors (not available); (c) drop the
  branch measurement (rejected: it hides regressions).
- Decision: the owner chose "Pin branches at the measured floor" on 2026-12-10.
  The pipeline pins branches at >= 85% (the CI-measured floor, run 48562235119)
  and lines at >= 99% (CI reaches it: 99.10%); the hardware-bound directions
  stay documented here.
- Status: open, recheck when a GPU-equipped runner exists.
- Next review: with the next maintenance cycle or a runner change.

## DEF-002: Mutation score gate not enforced in CI this cycle

- Affected: mutation testing (cargo-mutants).
- Requested standard: the maintenance workflow asks for >= 80% mutation score,
  enforced in CI.
- Measured: 2026-12-10, rounds 1-3: 353/441 = 80%, 370/439 = 84.3%,
  382/439 = 87.0%. The 57 remaining misses are documented clusters in
  docs/review_20261209.md (equivalent clamps, hardware paths, glyph arithmetic).
- Blocker: the owner excluded mutation testing from this maintenance cycle.
- Impact: none functional; the score is recorded here and in the review doc.
- Decision: owner instruction, 2026-12-10 ("no mutation testing").
- Status: open by owner instruction.
- Next review: next maintenance cycle.
## DEF-003: Lines gate sits on runner-measurement noise

- Affected: the lines >= 99% coverage gate in localPipeline.sh, on GitHub
  runners.
- Measured: 2026-12-10, one commit (c08453d), two runners: lines 99.10% on the
  rstop.yml runner (run 48564666936) and 98.99% on the release runner (run
  48564667163, gate failed). Cause: the release runner's VM exposed zero sysinfo
  Components, so two hardware-gated closure lines (system/mod.rs:174-175) never
  ran there. Session-wide CI line coverage ranged 98.03-99.10 across runs.
- Mitigation: test selftest_formats_a_present_temperature (8294cb3) pins the
  run.rs:156 closure on every runner; both workflow files now pin the tool
  versions (cargo-audit 0.23.0, cargo-llvm-cov 0.9.2, cargo-cyclonedx 0.5.10)
  so measurements stay comparable. After the fix, the two runner classes measure
  99.07-99.10; both pass the >= 99 gate.
- Residual risk: the two hardware-gated lines (system/mod.rs:174-175) cannot be
  pinned by a test; a runner class with no thermal components sits ~0.03-0.07
  points above the gate. A future runner change can flip it.
- Contingency (pre-agreed policy, DEF-001 pattern): if the gate flips again, pin
  lines at the measured floor and record the evidence here.
- Status: open.
- Next review: with the next runner change or maintenance cycle.
