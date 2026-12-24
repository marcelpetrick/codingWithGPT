# Restore an Ollama model from outside the office, through a CI merge request

**Result:** a deleted model was back on the office Ollama server in about 15 minutes. It was proven usable 6/6, and no one had to be on site.
The only path to the server was a GitLab CI runner in the office network. A draft "test only" merge request
started a pipeline, and the pipeline did the work. The merge request was never merged.

This directory holds the report and a reusable CI file. To restore your own model, go to [The template](#the-template).

## The situation

- A colleague's workflow tool calls one model on the shared Ollama server. Its Ollama node showed a red
  warning: the model was missing.
- An earlier disk cleanup had deleted that model.
- The owner was outside the office. The laptop could not reach the server.
- A GitLab runner in the office network could reach the server. An earlier AI-review job had already called it.

## What was done

1. Find the exact tag the consumer selects (from a screenshot of the node). Do not use a newer model as a substitute.
2. Find how the tag was built: the base model from the Ollama library, plus baked parameters
   (`num_ctx 262144`, `presence_penalty 0`). The old benchmark notes recorded the recipe and the base digest.
3. Read the project's CI file. Confirm that the runner can reach the server (an old job log showed a call to it).
4. Make a branch and one commit through the GitLab API (`glab api .../repository/commits`).
   The SSH push from the laptop failed (no SSH agent), and the API did not need it.
   The local clone of the colleague's branch stayed unchanged.
5. Open a **draft** merge request with "TEST ONLY, do not merge" in the title. A merge-request pipeline starts.
6. Cancel the duplicate pipelines (branch push and a second MR pipeline), so that only one pull runs.
7. Read the job log: before (model missing), pull (~21 GB in ~13 min, about 27 MB/s), create (0.3 s),
   after (the tag is in `/api/tags`, the base digest is the same as the recorded one), one test answer, 100% in VRAM.
8. Add a second job that proves the model is usable, not only present (see below). Run it.
9. Tell the colleague. Record a rule: this model must never be removed from the server.
10. Close the merge request without a merge, and delete the branch. The model stays on the server.

## The usability check

A one-word answer proves little. The consumer uses the model as an agent, so the check job tests that path:

| # | check | pass condition |
|---|---|---|
| 1 | tool call, thinking on | a real `get_weather` call with `city=Berlin` |
| 2 | tool-result round trip | the answer uses the tool's reply |
| 3 | reasoning | 17 × 23 − 46 = 345 |
| 4 | code | a C `clamp` function |
| 5 | long-context needle | a code hidden in a ~75k-token prompt is found, and the prompt is not cut |
| 6 | GPU fit | `size == size_vram` in `/api/ps` |

Result: 6/6 PASS, at about 130 tok/s. The needle prompt was read at about 4,600 tok/s, and the answer took 16 s.

## Lessons

- **Suspect the harness first.** The check failed twice before it passed, both times because of the test script:
  1. `yes | head` ended the job with exit 141 (SIGPIPE) under the runner's `pipefail`. Use `awk` to make filler.
  2. A 175 KB `jq --arg` ended the job with exit 126 ("Argument list too long", the 128 KB limit for one argument).
     Use `--rawfile` and send the body with `curl --data-binary @file`.
- **Never evict a colleague's model.** The check job fails if another model is loaded. It does not unload it.
- **Idempotent and safe.** The restore job skips what exists, never deletes, and fails on an empty or missing reply.
- **Protect what others depend on.** A disk cleanup must have a "never remove" list.

## The template

[`restore-ollama-model.gitlab-ci.yml`](restore-ollama-model.gitlab-ci.yml) is a cleaned version of the two jobs.
It needs a GitLab runner that can reach the Ollama server, and a job image with `curl`, `jq` and `awk`.

To use it:

1. Set `OLLAMA_HOST`, `MODEL_BASE`, `MODEL_TAG`, `MODEL_PARAMS` and `RESTORE_BRANCH`.
2. Add the file to the project's CI file on a new branch. Adjust `stage` to an existing stage.
3. Open a draft merge request from that branch. Read both job logs.
4. Close the merge request without a merge.

Limits:

- Write `MODEL_BASE` and `MODEL_TAG` with the tag (`name:tag`). The jobs compare the exact name in `/api/tags`.
- The answer checks are simple text matches. For example, check 2 passes if the answer contains "4" and "rain".
- Check 5 needs a context of about 75k tokens. A model with a smaller context fails it.
