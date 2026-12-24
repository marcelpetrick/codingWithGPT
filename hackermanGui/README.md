# Hackerman GUI

A small PyQt5 desktop window that sends a prompt to an OpenAI model and shows the answer as formatted Markdown. It gives you a quick way to ask a question without a browser, and it shows the token count.

<img src="usage.gif" width="620" alt="The Hackerman GUI window in a dark theme, with an API key field, a prompt field, a Go button, an empty result view and token counters. The recording shows an older version with a money counter.">

## Usage

You need Python 3.11 or later and an OpenAI API key. Run these commands in this directory:

```sh
python -m pip install -r requirements.txt
python hackermanGui.py
```

1. Enter your API key in the first field, or set `OPENAI_API_KEY` before you start the app.
2. Enter a prompt.
3. Click **Go**. The prompt field and the button stay blocked until the answer arrives.

The result view keeps all prompts and answers of the session. The footer shows the request time, the token counts and the model name. Check the charges in the [OpenAI usage dashboard](https://platform.openai.com/usage).

## Configuration

The app uses Chat Completions. Edit these values in `hackermanGui.py`:

| Value | Default |
|---|---|
| `MODEL` | [`gpt-5.6-sol`](https://developers.openai.com/api/docs/models/gpt-5.6-sol) |
| `reasoning_effort` | `none` |
| `temperature` | `0.2` |
| `max_completion_tokens` | `4000` |

## Known limits

- The API key field shows the key in plain text.
- The code does not handle API errors, such as a wrong key or a lost network connection.
- Each request contains only the current prompt. The model does not see earlier prompts.
- The window icon loads only if you start the app from this directory.
