# Bonsai 27B local runtime

This project provides a **local-only** runtime for the 1-bit Bonsai 27B GGUF. It runs a 27B model on a Linux laptop with an 8 GB NVIDIA GPU. It does not install llama.cpp, Ollama, packages, services, or model files outside this directory.

The server is llama.cpp's OpenAI-compatible HTTP server, built from PrismML's llama.cpp fork because Bonsai's `Q1_0_g128` weights require its custom CUDA kernels. This is deliberately not an Ollama installation or replacement.

## Layout

| Path | Purpose | Committed |
| --- | --- | --- |
| `scripts/` | Safe local build, model download, server, and check commands | Yes |
| `docs/` | Workflow and operational documentation | Yes |
| `runtime/` | Cloned llama.cpp source and local build output | No |
| `models/` | Downloaded model weights | No |
| `logs/` | Server PID and logs | No |

## Requirements

- An NVIDIA GPU and the CUDA toolkit. The recorded build used CUDA 13.3.
- `git`, `cmake`, Ninja, a C++ compiler and `curl`.
- Disk space for the 3.54 GiB model and the build output.

## Quick start

Run every command from this directory (`bonsaiTestrun/`):

```sh
./scripts/build-llama.sh
./scripts/download-model.sh
./scripts/start-server.sh
./scripts/check-server.sh
```

Stop the server with:

```sh
./scripts/stop-server.sh
```

The server binds only to `127.0.0.1:8080`; it is not reachable from the network. See [the workflow guide](docs/workflow.md) before running it.

## Configuration

The scripts take no arguments. Edit these values in the files:

| Value | File | Default |
| --- | --- | --- |
| `CMAKE_CUDA_ARCHITECTURES` | `scripts/build-llama.sh` | `86` (compute capability 8.6, RTX A2000) |
| `--ctx-size` | `scripts/start-server.sh` | `4096` |
| `--port` | `scripts/start-server.sh` | `8080`; change it also in the health check of this script and in `scripts/check-server.sh` |

## Verified configuration

The text-only model has been validated on this machine at a 4096-token context with one concurrent slot. It used 4,096 MiB of the RTX A2000's 8,192 MiB VRAM and generated approximately 15 tokens per second. `check-server.sh` confirms that the local OpenAI-compatible chat-completions endpoint responds; the model may spend its first tokens in its reasoning channel, so a short check response can have an empty visible `content` field while still being a successful completion.

The model is intentionally not imported into Ollama: the native Bonsai `Q1_0_g128` format requires PrismML's local llama.cpp fork and custom CUDA kernels.

## Known limits

- `build-llama.sh` clones the current default branch of the fork. It does not pin the recorded commit `62061f9`, so a new clone can differ.
- `start-server.sh` waits about 30 seconds for the server. If the server is not ready then, the script exits with code 1 but does not stop the process. Run `stop-server.sh` before you try again.
- The configuration is text-only. Vision, the speculative drafter and longer contexts are not tested.
