# Codex capacity continuity (decision brief)

This directory holds a decision brief, dated 2026-08-04: [idea.md](idea.md). It answers one question: how can you continue Codex work in a supported way when an included usage window is exhausted?

**Verdict: do not build automatic account rotation.** The brief states that OpenAI's Terms prohibit circumventing rate limits. Despite the directory name, there is no account switcher here, and there is nothing to install or run.

## The three paths

| Path | Idea | Weighted score (of 5) | Verdict in the brief |
| --- | --- | ---: | --- |
| 1. Native capacity extension | One identity. Use credits, earned resets or a plan upgrade. | 4.7 | Recommend now |
| 2. API-first budget broker | Move automation to API-key mode and meter the cost per project. | 4.1 | Recommend for scaled automation |
| 3. Multi-profile monitor | One `CODEX_HOME` per legitimate identity. A person confirms each switch. | 2.7 | Use only for identity separation |

## What else is in the brief

- Diagrams (Mermaid) of the trade-off and of each path.
- A monitor contract and go / no-go controls for an implementation.
- Test evidence with `codex-cli 0.146.0` on Linux, including a parser proof of concept that passed 3/3 fixtures.
- A source register with links to OpenAI pages.

## Known limits

- The directory contains only the brief. The parser appears as a code block, and its test fixtures are not included.
- Prices, limits, terms and protocol details are a snapshot of 2026-08-04.
- The brief says it is a product and engineering risk assessment, not legal advice.
- The score for path 2 is 4.1 in the brief. Its listed criterion scores and weights give 4.0.
