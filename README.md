# Levantica

A Material You terminal emulator built with Tauri 2, React, TypeScript, and xterm.js.

## Features

- **Material You Dynamic Theming** — Generates full color palettes and xterm themes using `@material/material-color-utilities`.
  - Dark, light, and system theme modes
  - Contrast levels (`standard`, `medium`, `high`) and scheme variants (`tonalSpot`, `vibrant`, `expressive`, `neutral`)
  - Optional wallpaper color extraction (`followWallpaper`) or custom seed color
- **Tabs & Split Panes** — Multi-tab sessions with horizontal and vertical split panes.
- **Frameless & Transparent Window** — Borderless window with adjustable background opacity.
- **Hardware-Accelerated Rendering** — Powered by `xterm.js` with WebGL and Canvas addons, backed by `portable-pty` in Rust.

## Tech Stack

- **Backend:** Rust, Tauri 2, `portable-pty`
- **Frontend:** React 19, TypeScript, Vite, `xterm.js`, `@material/material-color-utilities`, `lucide-react`

## Development

### Prerequisites

- Node.js & npm
- Rust toolchain & Tauri 2 system dependencies

### Commands

```bash
# Install dependencies
npm install

# Run in development mode
npm run tauri dev

# Build for production
npm run tauri build
```
