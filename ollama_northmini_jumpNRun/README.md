# Ollama Northmini Jump n Run

A prototype of a 2D side-scrolling platformer for the browser, written in plain JavaScript on a canvas.
It is an experiment in autonomous game development from one prompt, [vision.md](vision.md).

**Status: not a complete game.** The page shows a coloured rectangle that can walk and jump on a brown ground strip.
Most of the game rules exist as classes, but the main loop does not connect them (see [Known limits](#known-limits)).

## Run

You need Node.js 24.15 or later in the 24.x series, or Node.js 26 or later.

```bash
git clone https://github.com/marcelpetrick/codingWithGPT.git
cd codingWithGPT/ollama_northmini_jumpNRun
npm ci
npm run dev        # opens http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run build` | Type-checks, then builds into `dist/` |
| `npm run serve` | Serves the built files from `dist/` |
| `npm run test` | Runs the Vitest unit tests |
| `npm run lint` | Runs ESLint on `src`, `tests` and `vite.config.js` |
| `npm run type-check` | Checks `tests/setup.ts` and `vite.config.js` |
| `npm run format` | Rewrites the files in `src` with Prettier |
| `npm run ci` | Runs lint, type-check, test and build |

## Controls

| Key | Action |
|---|---|
| Arrow left/right, or A/D | Move |
| Space, arrow up, Z, or a mouse button | Jump. Press again in the air for a double jump |
| Escape | Pause and resume |
| R | Restart, only after "game over" |

## Code

`src/main.js` starts `src/game/CoreGame.js`, which owns the loop (fixed step of 1/60 s) and all other systems.

| Path in `src/` | Content |
|---|---|
| `entities/Player.js` | Movement, acceleration, gravity, jump |
| `levels/` | Level data, platforms, coins, enemies, checkpoints |
| `physics/`, `systems/` | General physics and collision code, not connected to the player |
| `ui/UIManager.js` | HUD, pause and game-over screens |
| `input/`, `renderer/`, `core/` | Keyboard and mouse, renderer, asset loader |

## Known limits

- **One level.** Only "Forest Path" is defined. Nothing sets the level as complete.
- **No collisions with objects.** Coins, the enemy and the checkpoint are drawn, but the player cannot touch them. The score and the lives do not change.
- **No game over.** Lives never decrease, so the restart path is not reachable in play.
- **No start screen.** The game starts immediately.
- **Missing assets.** `src/core/Assets.js` requests pictures and sounds from `/assets/`. These files are not in the repository. The game writes a console warning and draws plain shapes.
- **Unused class.** The page uses `src/game/CoreGame.js`. Only the unit tests use `src/game/Game.js`.
- **Optimistic reports.** [PROJECT_STATUS.md](PROJECT_STATUS.md) and [IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md) describe three levels and a production-ready game. The code does not agree. They also list `npm run test:firefox`, which does not exist.
