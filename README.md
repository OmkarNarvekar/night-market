# Night Market

A 30-day hustle in Grimm City. A modern take on the classic Drug Wars trading game, built for phone and tablet browsers.

Buy low in one district, cross town, sell high, and pay off the loan shark before 10% a day eats you alive.

## Play

- Open the GitHub Pages site on an iPhone or iPad, then use Share → Add to Home Screen for full-screen play.
- Or run it locally: `npm install && npm run dev`, then open the printed network URL on your phone.

## Build

| Command | Output |
| --- | --- |
| `npm run dev` | Dev server, reachable from devices on your network |
| `npm run build` | `dist/`, static files for any host (GitHub Pages deploys this on push to `main`) |
| `npm run build:single` | `dist-single/index.html`, one self-contained file that runs anywhere |

## Architecture

The game is split into layers that only talk downward, so new content and mechanics slot in without touching the engine.

```
src/
  content/     Data: goods, districts, market headlines, run config (JSON)
  core/        Simulation: no DOM, deterministic, seeded RNG
    game.ts      Run lifecycle, commands in, events out
    system.ts    The GameSystem interface every mechanic implements
    systems/     market, finance, progression (heat, encounters, perks come next)
    selectors.ts Read-only helpers over state
  ui/          Presentation: screens, sheets, motion, feedback; holds no rules
  platform/    Storage and synthesized audio
  styles/      Design tokens, base and screen styles
```

- **Add a district or product:** edit the JSON in `src/content/`.
- **Add a mechanic:** write a `GameSystem` in `src/core/systems/` and register it in `systems/index.ts`.
- **Determinism:** the RNG state lives in the run state, so saves resume exactly and the daily run is the same for everyone.

## Roadmap

1. Playable core (this): market with price impact, news spikes and crashes, debt and bank, streaks, milestones, daily run.
2. Tension: Heat, encounters with choices, contacts and rumors, perk drafts, boss contracts.
3. Look and feel: layered diorama map, richer travel, ambient audio.
4. Meta: Rep, unlocks, characters, collection book, challenges.
5. Balance and test.
