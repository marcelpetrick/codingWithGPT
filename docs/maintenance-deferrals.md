# Maintenance deferrals

## Open items (2026-12-25)

| ID | Item | Evidence and impact | Recheck |
| --- | --- | --- | --- |
| CWG-04 | v4 Ollama benchmark sandbox image | The experiment uses a recorded sandbox environment. A new Python image would change that environment for rebuilt benchmarks. | Test an updated base image as a separate benchmark environment. |
| CWG-06 | Dependabot version updates | The repository has security updates enabled and no .github/dependabot.yml. Scheduled version updates would open new pull requests. | Review if scheduled update pull requests are wanted. |
| CWG-07 | External documentation links | The initial probe verified 801 unique destinations. Other requests returned errors or used non-public targets. This includes private GitHub repositories, authenticated alert pages, and historical source links that may have moved. | Verify restricted links with the right access. Replace an expired reference when a matching source is available. |
| CWG-08 | rstop branch coverage diagnostic | The existing Rust toolchain warns that branch coverage is unstable. Baseline and candidate both measured 99.40% lines and 86.21% branches, and the gate passed. | Review when stable branch coverage is available for the pinned Rust toolchain. |
| CWG-09 | PyQt5 5.15.12 | It crashes in `QApplication` on Python 3.13 and 3.14 on the development machine. Six projects stay at 5.15.11. | Test the next PyQt5 or PyQt5-Qt5 release. |
| CWG-10 | Pillow `ImageMath` advisory | It affects Pillow up to 13.0.0 and has no patched release. No Python file here uses `ImageMath`. | Update all Pillow pins when a patched release is available. |
| CWG-11 | Fontsource 6.0.0 in `fanzines-fork` | The new major version came out on 2026-12-25, the day of the check. 22 font packages stay at 5.3.x. | Read the release notes and compare the rendered fonts after 2027-01-08. |
| CWG-12 | TypeScript 7 in `fanzines-fork` | The fork pins 6.0.3. Version 7 is a new major version and was not tested. | Test it when the AdonisJS and Vue tools support it. |
| CWG-13 | Repository-wide coverage and mutation gates | The goal is 99% line coverage, 99% branch coverage and 80% mutation score. Most of the 171 projects are small experiments without tests. Only four Python projects and rstop enforce coverage in their pipeline, and only MR Review Analytics has a mutation gate. | The owner decides which projects need these gates. |

Closed on 2026-12-24: CWG-01, CWG-02, CWG-03 and CWG-05. The updates and exact pins are in place. Three lines without an exact version stay in `llm_swebench_benchmark`, which is a frozen benchmark.
