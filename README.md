# Cardinal Nest

## Project Overview
- **Name**: Cardinal Nest (code name: webapp)
- **Goal**: A small browser game. You are a red cardinal who builds a nest, raises chicks, and protects the family from predators.
- **Features**:
  - Phase 1: fly to twigs, carry them to the dashed nest ring. 8 twigs lays 3 eggs.
  - Phase 2: catch bugs and feed the hungry chicks. Eggs hatch into chicks, and chicks fledge after a while.
  - Predators: eagles circle the nest, then dive to snatch an egg or chick. Snakes slither in from the ground.
  - Defend by pecking (Space, right-click, or the Peck button). Pecks scare off eagles and snakes.
  - You have 3 lives. Score and best score are stored in `localStorage`.

## Current Status
- Completed: full game loop (build, raise, predators, lives, score, pause, best score), keyboard/mouse/touch controls
- Not yet: sound effects, difficulty options, leaderboard

## URLs and Entry Points
- `GET /`: game page (Hono JSX renderer)
- `GET /static/game.js`: game logic and canvas rendering (client-side only)
- `GET /static/style.css`: page and overlay styles

No API endpoints. The game runs entirely in the browser, so no data is stored on the server.

## Controls
- **Move**: arrow keys / WASD, or drag with mouse or finger
- **Pick up / drop**: fly into a twig or bug, then into the nest ring
- **Peck**: Space, right-click, or the Peck button
- **Pause**: P or Esc

## Data Architecture
- **Data Models**: in-memory game state (`game` object in `game.js`)
- **Storage Services**: browser `localStorage` for best score only
- **Data Flow**: input -> `update(dt)` -> `render()` on a `requestAnimationFrame` loop

## Recommended Next Steps
1. Add sound effects for pecks, hatching, and predator attacks
2. Add difficulty levels (predator speed and spawn rate)
3. Persist a leaderboard in Cloudflare D1 if global scores are wanted

## Deployment
- **Platform**: Cloudflare Pages (Hono + Vite build, `dist/`)
- **Status**: Local sandbox only (PM2 on port 3000). Not yet deployed.
- **Tech Stack**: Hono, TypeScript JSX, HTML5 Canvas, vanilla JavaScript
- **Last Updated**: 2026-12-09
