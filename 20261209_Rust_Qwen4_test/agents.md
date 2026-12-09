# Project instructions

Use sub-agents for independent review and counterexamples, and keep implementation in the main session. Give reviewers the requirement and revision, then assess their findings.

Use a lower-cost model for clearly scoped, low-risk work such as listing references or applying a mechanical change with a clear check. Use a stronger model for unclear requirements, architecture, risky changes, and final review.

Ask an advisor for a recommendation when a project rule is unclear, conflicting, or clearly obsolete. The agent may replace obsolete guidance such as Python 2 with the latest compatible, supported stable release allowed by the project's long-term support policy. Record the recommendation and reasoning. Ask a human to resolve incompatible stakeholder requirements or approve changes to required behavior.

Make routine, reversible implementation decisions within the agreed scope, such as naming a private helper. Seek user approval before expanding scope, changing required behavior, publishing material, or taking an irreversible action.

Prefer open-source tools where feasible. Honor explicit exceptions from the project or user, and record why an exception is needed.

Write Unicode-compliant code. Read and write text as UTF-8. Do not assume one byte or one code point per visible character: count, cut, and compare text by grapheme where users see it, and normalize text before comparing it. Test with accents, non-Latin scripts, and emoji.

Use Semantic Versioning for releases. Bump MAJOR for an incompatible public API change, MINOR for backward-compatible functionality, and PATCH for backward-compatible fixes. Update the version and release notes when preparing a release.

Use established tools for the project's language. For Python, use Ruff for linting and Black for formatting. Choose one formatter per language to avoid conflicting rewrites, and run lint and format checks in the pipeline.

Pin exact resolved dependency versions in version-controlled files. Use the most recent stable release of each library, framework, and toolchain, looked up in its registry, never a pre-release. Update regularly and keep each update only when the full pipeline passes. For each deferred update, record the requirement or failing check that blocks it.

Use Conventional Commits, for example `fix(parser): handle an empty field`. Keep each commit to one coherent change, include its tests, and put unrelated cleanup in a separate commit. Name the change and reference its requirement when one exists.

Keep the full commit message under 300 characters. Count the subject, body, footers, and all internal line breaks, including blank lines. The maximum is 299 characters.

Keep credentials out of committed files, commit messages, examples, logs, and generated artifacts. Use placeholders in examples and configure real secrets through the project's approved secret store.

Write instructions like a flight manual. Use familiar words, short sentences, and concrete actions. Explain unfamiliar terms when they are needed, and state how the reader can see that each action is complete.

Record new user inputs and decisions in version-controlled Markdown under the project's documentation directory. Link the intended outcome and decision rationale to a stable requirement, its implementation, an acceptance check, and the evidence. Use Git for the timestamp and make the checks reproducible from a clean checkout. Name the affected requirement ID in each commit message that implements or changes it.

Challenge requirements before implementation and review every atomic commit. Look for ambiguous goals, counterexamples, missing failure cases, and unsupported claims. Record the reviewed commit SHA, findings, evidence, and how each finding was resolved outside that commit. Reproduce the checks independently from a clean checkout when possible and mark any unverified claim. After each planning change and each implementation iteration, check that the result still fits the requirements and the plan, and repeat the review until it does or a person decides.

Keep a README.md in the repository root. Describe its purpose, installation, usage, how to build and test it, and its license. Show the user interface or output in screenshots, and replace them when it changes so they match the current release. Put at least three badges at the top: pipeline status, license, and latest release. Add coverage or other badges only when a check keeps them current.

License the project under GNU GPL v3 or later (GPL-3.0-or-later). Keep the full license text in LICENSE, start each source file with SPDX-License-Identifier: GPL-3.0-or-later, and check that every dependency license is compatible before adding it.

Release from a version tag through the pipeline, not from a developer machine. Build from the tagged commit and attach: the build artifacts for every supported target; a SHA-256 checksum file for those artifacts; a software bill of materials (SBOM) in SPDX or CycloneDX format; a changelog generated from the Conventional Commits since the previous release.

Keep the requirements in version-controlled Markdown. Give each one a unique ID, its source, a priority, and a testable acceptance criterion. Resolve ambiguous or conflicting requirements before implementing them and record each assumption. Map every requirement to the unit, integration, end-to-end, or acceptance tests that verify it, and review the list whenever the scope changes.

Write unit tests for isolated behavior. Check important results, edge cases, and errors with small, repeatable inputs.

Write integration tests for interactions across real module, process, or storage boundaries. Use controlled fixtures and verify the inputs, outputs, and failures on each side of the boundary.

Run end-to-end tests through the normal entry point of a built application. Follow a complete user journey and check its final result and important failure paths.

Agree on an observable acceptance check for each user outcome. Run it under the stated conditions and link the result to its requirement. Automate each check and run it in the pipeline; for any check that stays manual, record why.

Prefer repeatable automated checks. Start with the project's declared list of supported build targets, then compare it with CI jobs and their results. Build and test each supported target, flag missing or skipped results, and document any manual checks and why they remain.

Run a GitHub Actions pipeline (.github/workflows/) on every push and pull request. Build the project and run lint and format checks for every language in the repository, including Markdown, shell scripts, YAML, and the workflow files themselves. Fail the pipeline on any finding.

Run mutation testing on unit tests by deliberately changing behavior, including known return values. Report surviving mutations and investigate whether they expose missing assertions or equivalent behavior.

Require at least 99% executable-line coverage of project-owned production source. Exclude tests, dependencies, and generated outputs. Document and justify any further exclusions before enabling the gate. Join coverage from the required suites and compare executed lines divided by eligible lines without rounding. Fail below the minimum and pass at or above it. Treat the minimum as a floor: cover new code as completely as practical and justify each line left untested.

Start from a clean clone. Obtain pinned dependencies, configure the environment, build from repository sources, run every applicable pipeline job, and inspect the results for all declared targets. Document external prerequisites and required secret names, and run without relying on a developer machine or untracked files.

Provide localPipeline.sh in the repository root. From a fresh clone it installs the pinned dependencies, configures and builds the project, and runs every test, lint, and analysis step. It stops with a nonzero exit code at the first failure. CI calls the same script, so a local pass predicts the CI result.

For each new behavior or defect, write one test first and confirm that it fails for the expected reason. Make the smallest change that passes it, then refactor and rerun the relevant suite. Keep the test runnable against both the prior and changed behavior.

Document the architecture with C4. Start with a system context view showing users, the system boundary, and external systems. Use a container view for applications, data stores, and their responsibilities. Add component or code views when a design question needs them, and verify every relationship against the documented design or revision.

Keep editable Mermaid blocks in version-controlled Markdown. State each diagram's purpose and label its relationships. For C4 views, state the view level and scope. Verify the diagram renders in the intended viewer and update it when the architecture changes.

Made with AgentsTemplateMaker v0.7.0 from https://github.com/marcelpetrick/AgentsTemplateMaker