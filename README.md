# VoxelWars — Gravity-Flip Sky Bedwars

[![make.fun](https://img.shields.io/badge/make.fun-make--minecraft--01-22c55e)](https://make.fun)
[![Offline Chrome](https://img.shields.io/badge/browser-offline%20Chrome-3b82f6)](#run)
[![License: MIT](https://img.shields.io/badge/license-MIT-eab308)](LICENSE)

A self-contained 3D voxel Bedwars sandbox built with plain ES modules and bundled Three.js — zero build step, zero network calls, zero environment variables.

## The Twist

Four floating voxel islands hover over an endless sky void:
- **Red Base (Below)** — Gravity pulls **DOWN** (`▼`). Gather Iron (every 2s) and Gold (every 8s), armor your bed with Wool, Timber, and Stone, and buy gear at the Base Shop.
- **2 Mid Diamond Islands (Horizon)** — Suspended along the glowing **Gravity Mid-Line (`y = 14`)**, spawning Diamonds for permanent team upgrades (Sharpness, Protection, Forge Speed).
- **Blue Base (Inverted Above)** — Cross the mid-line and **gravity flips UP (`▲`)**, smoothly rolling your camera 180° so the upside-down Blue sky island becomes your floor! Bridge upward into the sky, storm their inverted citadel, smash the Blue Bed, and score final eliminations to win.

## Controls

| Input | Action |
|---|---|
| `WASD` | Move / Strafe |
| `Space` | Jump (away from active gravity!) |
| `Shift` | Sneak & Safe Bridge Edge-Guard |
| `Left Click` | Mine Block / Sword Attack |
| `Right Click` | Place Block / Use Item / Open Shop Pedestal |
| `1`–`6` or `Scroll` | Select Hotbar Slot (Sword, Wool, Timber, Stone, Pickaxe, Fireball) |
| `B` | Toggle Item & Team Upgrade Shop |
| `R` | Instant Restart |
| `Esc` | Pause / Release Cursor |

## Bedwars Balance

- **Base Forge**: Iron every `2s`, Gold every `8s` (upgradable to 2x with Diamonds).
- **Mid Shrines**: Diamonds every `12s` with live 3D countdown holograms.
- **Block Costs**: Wool (`4 Iron` → 16), Timber (`4 Gold` → 8), Stone (`12 Iron` → 8).
- **Respawn Rule**: `5s` respawn while your team's Bed stands; once destroyed, eliminations are **Final**.
- **Local AI & Stats**: Local AI Red teammate + 2 Blue defenders/bridgers, with `localStorage` win/bed/kill leaderboard.

## Run

Package the submission bundle into `out/`:

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Serve and play locally in desktop Chrome:

```bash
node serve.ts
# Open http://localhost:8080
```

Staging scenes for deterministic screenshots:
- `http://localhost:8080/?shot=cover`
- `http://localhost:8080/?shot=bridge`
- `http://localhost:8080/?shot=bed`
- `http://localhost:8080/?shot=win`
