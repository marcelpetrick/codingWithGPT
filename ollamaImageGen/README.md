# Ollama Image Generation

Two command-line scripts that make a PNG from a text prompt. One uses an Ollama server, the other uses a local GPU.

> **Result (Ollama 0.30.6): image generation failed on the Linux server with an Nvidia GPU.** The model pull worked. The generation needs Apple MLX. Use the `diffusers` script on Linux.

| | `generate_image.py` | `generate_image_diffusers.py` |
|---|---|---|
| Runs on | an Ollama server, through its API | the local machine, with a CUDA GPU |
| Default model | `x/flux2-klein` (~5.7 GB) | `black-forest-labs/FLUX.1-schnell` (~23 GB download) |
| Linux | failed with Ollama 0.30.6 | supported |

## With Ollama

```bash
pip install requests
python generate_image.py "sunset over the ocean" --pull
python generate_image.py "cyberpunk cityscape" --model x/z-image-turbo --size 1024x1024
```

| Option | Default | Meaning |
|---|---|---|
| `--host` | `http://192.168.100.37:11434` | URL of the Ollama server |
| `--model` | `x/flux2-klein` | `x/z-image-turbo` (~12.7 GB) is the other known model. It is tight on a 12 GB GPU |
| `--size` | `1024x1024` | image size |
| `--out` | `output/` next to the script | output directory |
| `--pull` | off | pull the model if the server does not have it |

The script calls `/v1/images/generations` first. If that fails, it calls `/api/generate`.

## With diffusers

Run this on the machine that has the GPU. The first run downloads the model to `~/.cache/huggingface/`.

```bash
pip install diffusers transformers accelerate torch sentencepiece protobuf
python generate_image_diffusers.py "cyberpunk cityscape" --steps 4 --size 1024x1024 --seed 42
```

Other options: `--model`, `--guidance` (default `0.0`) and `--out`.

Both scripts name the file `YYYYMMDD_HHMMSS_<first 40 characters of the prompt>.png`.

## Known limits

- With Ollama 0.30.6 on Linux, both endpoints returned HTTP 500: `mlx runner failed: failed to initialize MLX: failed to load MLX dynamic library`. The Ollama blog announced Linux and Windows support for later. Newer versions are not tested here.
- `generate_image_diffusers.py` loads the full pipeline on the GPU and has no CPU offload. Its header names 12 GB of VRAM as tested, but the weights are about 23 GB.
- Without a CUDA GPU, the `diffusers` script uses the CPU and is very slow.
- `--pull` does not check for errors in the pull stream. It can print "ready" after a failed pull.

Related: [Ollama server benchmark and model list](../ollamaClaudeCode_v0/LOCAL_OLLAMA_SERVER.md).
