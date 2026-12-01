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

## Installation (Linux)

### Quick Install (`curl`)

```bash
curl -fsSL https://raw.githubusercontent.com/skinkai-killface/levantica/main/install.sh | bash
```

To uninstall:

```bash
curl -fsSL https://raw.githubusercontent.com/skinkai-killface/levantica/main/install.sh | bash -s -- --uninstall
```

### Packages

Download the latest package for your distribution from [GitHub Releases](https://github.com/skinkai-killface/levantica/releases):

- **Debian / Ubuntu (`.deb`):**
  ```bash
  sudo apt install ./Levantica_*_amd64.deb
  ```
- **Fedora / RHEL (`.rpm`):**
  ```bash
  sudo dnf install ./Levantica-*.x86_64.rpm
  ```
- **Universal (`.AppImage`):**
  ```bash
  chmod +x Levantica_*_amd64.AppImage
  ./Levantica_*_amd64.AppImage
  ```
- **Arch Linux / CachyOS (`PKGBUILD`):**
  ```bash
  git clone https://github.com/skinkai-killface/levantica.git
  cd levantica/packaging/aur
  makepkg -si
  ```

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
