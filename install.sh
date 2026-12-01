#!/usr/bin/env bash
set -euo pipefail

REPO="skinkai-killface/levantica"
APP_NAME="levantica"
BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/applications"
ICON_DIR="${HOME}/.local/share/icons/hicolor/128x128/apps"

if [[ "${1:-}" == "--uninstall" ]]; then
  echo "Removing ${APP_NAME}..."
  rm -f "${BIN_DIR}/${APP_NAME}"
  rm -f "${APP_DIR}/${APP_NAME}.desktop"
  rm -f "${ICON_DIR}/${APP_NAME}.png"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${APP_DIR}" >/dev/null 2>&1 || true
  echo "Levantica uninstalled."
  exit 0
fi

ARCH="$(uname -m)"
if [[ "${ARCH}" != "x86_64" ]]; then
  echo "Unsupported architecture: ${ARCH} (only x86_64 is currently supported)." >&2
  exit 1
fi

for cmd in curl tar install; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "Required command not found: ${cmd}" >&2
    exit 1
  fi
done

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

ARCHIVE_URL="https://github.com/${REPO}/releases/latest/download/levantica-linux-x86_64.tar.gz"
echo "Downloading Levantica from ${ARCHIVE_URL}..."
curl -fL --progress-bar "${ARCHIVE_URL}" -o "${TMP_DIR}/levantica.tar.gz"

tar -xzf "${TMP_DIR}/levantica.tar.gz" -C "${TMP_DIR}"

mkdir -p "${BIN_DIR}" "${APP_DIR}" "${ICON_DIR}"
install -Dm755 "${TMP_DIR}/levantica" "${BIN_DIR}/levantica"
install -Dm644 "${TMP_DIR}/levantica.desktop" "${APP_DIR}/levantica.desktop"
install -Dm644 "${TMP_DIR}/levantica.png" "${ICON_DIR}/levantica.png"

sed -i "s|^Exec=.*|Exec=${BIN_DIR}/levantica|" "${APP_DIR}/levantica.desktop"

command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${APP_DIR}" >/dev/null 2>&1 || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true

echo ""
echo "Levantica installed to ${BIN_DIR}/levantica"
if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "Note: ${BIN_DIR} is not in your PATH. Add it with:"
  echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
fi
