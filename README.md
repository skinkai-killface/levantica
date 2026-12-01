# Levantica

Material You terminal emulator for Linux built on Tauri 2, React, and xterm.js.

## Features

- Dynamic Material You color schemes (`dark`, `light`, `system`) with contrast and palette variant controls
- Wallpaper color extraction (Hyprland/Wayland/X11) or custom seed color
- Tabs and horizontal/vertical split panes with live `/proc` working directory inheritance
- Tiling WM mode (borderless, no window controls), auto-hide header, and Zen mode (`Ctrl+Shift+Z`)
- Buffer search (`Ctrl+Shift+F`) with case-sensitive and regex toggles
- Right-click context menu, middle-click paste, and optional copy-on-select
- Configurable cursor style, padding, font, background opacity, and inactive pane dimming stored in `~/.config/levantica/config.json`
- CLI flags (`levantica -d <dir>`, `levantica -e <cmd...>`)

## Installation

### Quick install

```bash
curl -fsSL https://raw.githubusercontent.com/skinkai-killface/levantica/main/install.sh | bash
```

Uninstall:

```bash
curl -fsSL https://raw.githubusercontent.com/skinkai-killface/levantica/main/install.sh | bash -s -- --uninstall
```

### Packages

Download packages from [GitHub Releases](https://github.com/skinkai-killface/levantica/releases):

- **Debian / Ubuntu:** `sudo apt install ./Levantica_*_amd64.deb`
- **Fedora / RHEL:** `sudo dnf install ./Levantica-*.x86_64.rpm`
- **AppImage:** `chmod +x Levantica_*_amd64.AppImage && ./Levantica_*_amd64.AppImage`
- **Arch Linux / CachyOS:**
  ```bash
  git clone https://github.com/skinkai-killface/levantica.git
  cd levantica/packaging/aur
  makepkg -si
  ```

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+T` | New tab |
| `Ctrl+Shift+W` | Close active pane / tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab |
| `Ctrl+1..9` | Switch to tab |
| `Ctrl+Shift+D` | Split vertically |
| `Ctrl+Shift+E` | Split horizontally |
| `Ctrl+Alt+Left/Right` | Focus neighbor pane |
| `Ctrl+Shift+F` | Search in terminal |
| `Ctrl+Shift+Z` | Toggle Zen mode (hide header) |
| `Ctrl+Shift+C` / `Ctrl+Shift+V` | Copy / Paste |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Zoom in / out / reset |
| `Ctrl+,` | Toggle theme settings |

## Building from source

Requires Node.js, npm, Rust, and Tauri 2 Linux dependencies (`webkit2gtk-4.1`, `gtk3`, `libayatana-appindicator`).

```bash
npm install
npm run tauri dev
npm run tauri build
```

## License

[MIT](LICENSE)
