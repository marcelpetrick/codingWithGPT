# Maintenance deferrals

## Open items (2026-12-14)

| ID | Item | Evidence and impact | Recheck |
| --- | --- | --- | --- |
| CWG-01 | MR Review Analytics dependency updates | The push workflow runs the project's existing mutation gate. The maintenance run excluded mutation testing. Updates for regex, Black, Playwright, Ruff, regex type stubs, uv-build, and mutmut are pending. GitHub has no open alert for this project. | Review when a run may execute the project's full CI. |
| CWG-02 | LinkedIn Reply Assistant dependency and base image updates | A push touching the project triggers GHCR publication with version and latest tags. The maintenance run excluded publication. HTTPX, PySide6 Essentials, PyYAML, Playwright, Ruff, YAML type stubs, and Python 3.14.11 remain pending. | Review during a maintenance run that allows the normal container publication. |
| CWG-03 | NumPy 2.5.5 in the HTTP image demo | PyPI requires Python 3.12 or later for 2.5.5. The demo passed on its documented Python 3.11 with NumPy 2.4.6. | Review when the demo changes its Python minimum. |
| CWG-04 | v4 Ollama benchmark sandbox image | The experiment uses a recorded sandbox environment. A new Python image would change that environment for rebuilt benchmarks. | Test an updated base image as a separate benchmark environment. |
| CWG-05 | Legacy requirements with ranges or missing versions | 66 requirements in 27 projects still use ranges or omit a version. This includes projects that need hardware, service credentials, or representative input data. The registry check alone cannot establish compatibility. | Pin each project after it has a reproducible local check and a supported interpreter. |
| CWG-06 | Dependabot version updates | The repository has security updates enabled and no .github/dependabot.yml. Scheduled version updates would open new pull requests. | Review if scheduled update pull requests are wanted. |
| CWG-07 | External documentation links | The initial probe verified 801 unique destinations. Other requests returned errors or used non-public targets. This includes private GitHub repositories, authenticated alert pages, and historical source links that may have moved. | Verify restricted links with the right access. Replace an expired reference when a matching source is available. |
| CWG-08 | rstop branch coverage diagnostic | The existing Rust toolchain warns that branch coverage is unstable. Baseline and candidate both measured 99.40% lines and 86.21% branches, and the gate passed. | Review when stable branch coverage is available for the pinned Rust toolchain. |
