# MP3 Player

A Windows desktop MP3 player built with Electron, featuring **threshold-random playlist selection**: tracks are picked randomly, but a played track only re-enters the pool after a configurable percentage of the playlist has been played. This spreads playback evenly across your library instead of clustering repeats.

## Features

- **Threshold-random selection** — adjust the cooldown percentage (0–100%) with a live slider; the pool indicator shows how many tracks are currently eligible
- **Draggable seek bar** — click or drag anywhere on the progress bar to jump; playback continues from the new position
- **Volume control** — slider in the bottom bar, kept in sync with global shortcuts and saved between sessions
- **Global media keys** — control the player even when another app has focus
- **Multiple folders** — add several music folders, switch the active one with a click
- **History navigation** — Prev/Next walk through your session history like a queue
- **Auto-play** — optionally continue to the next track automatically when one ends
- **Clean UI** — dark theme, no menu bar, dynamic play/pause button (▶ / ⏸)

## Keyboard & Media Key Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / pause |
| `→` or `N` | Next track |
| `←` or `P` | Previous track |
| `F` | Toggle fullscreen |
| `⏮` (global) | Previous track |
| `⏭` (global) | Next track |
| `⏯` (global) | Play / pause |
| `Alt+⏭` (global) | Volume up (5% steps) |
| `Alt+⏮` (global) | Volume down (5% steps) |

System volume keys and the OS speaker icon also work, since the player uses the default audio endpoint.

## How Threshold Selection Works

Given a threshold of **T%** and a playlist of **N** tracks, a track that has just been played becomes eligible again only after at least `ceil(T / 100 × N)` plays have happened elsewhere in the playlist. When no track is eligible yet (possible with small playlists at high thresholds), the least-recently-played track is chosen instead. Counters reset each time you switch folders or restart the app.

- `0%` — pure random: any track can play again immediately
- `100%` — round-robin-ish: every track plays once before any repeats

## Building

Requires [Node.js](https://nodejs.org/) 18+ and npm.

```powershell
npm install        # install dependencies
npm run build      # compile TypeScript + bundle the renderer
npm test           # run selector unit tests
npm run pack       # build + package into a Windows .exe
```

`npm run pack` produces:

```
releases\<timestamp>\MP3 Player-win32-x64\MP3 Player.exe   # the actual build
releases\current\                                          # junction pointing at the newest build
```

Always launch via `releases\current\MP3 Player.exe` — the junction is re-pointed to the newest build on every pack, so that path is stable. The whole `MP3 Player-win32-x64` folder is the app; zip it to distribute.

The packaged executable is **unsigned**, so Windows SmartScreen may warn on first run on other machines.

## Configuration & Data

Settings (folders, threshold, auto-play, volume) are stored per-user in:

```
%APPDATA%\MP3 Player\settings.json
```

Rebuilding or upgrading the app does not touch these settings.

## Project Structure

```
src/
  main/        Electron main process (window, IPC, media protocol, settings)
  renderer/    UI (HTML/CSS/TypeScript)
  shared/      Types and the ThresholdSelector logic
build/         App icons
pack.js        Packaging helper (timestamped builds + stable junction)
test/          Selector unit tests
```

## License

MIT