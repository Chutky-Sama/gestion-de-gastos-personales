#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
VERSION="${APP_VERSION:-$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' package.json | head -n 1)}"
ARCH="${LINUX_ARCH:-amd64}"
ARTIFACT_DIR="${ARTIFACT_DIR:-$ROOT/artifacts/linux}"
APPDIR="$ARTIFACT_DIR/NeonKakeibo.AppDir"
DEB_ROOT="$ARTIFACT_DIR/deb-root"
NODE_BIN="$(command -v node)"

if [[ -z "$VERSION" || ! -x "$NODE_BIN" ]]; then
  echo "No se pudo determinar la versión o encontrar Node.js." >&2
  exit 1
fi

rm -rf "$APPDIR" "$DEB_ROOT"
mkdir -p \
  "$APPDIR/usr/bin" \
  "$APPDIR/usr/lib/neon-kakeibo/app" \
  "$APPDIR/usr/share/applications" \
  "$APPDIR/usr/share/icons/hicolor/256x256/apps" \
  "$DEB_ROOT/DEBIAN" \
  "$DEB_ROOT/opt/neon-kakeibo" \
  "$DEB_ROOT/usr/bin" \
  "$DEB_ROOT/usr/share/applications" \
  "$DEB_ROOT/usr/share/icons/hicolor/256x256/apps"

cp -L "$NODE_BIN" "$APPDIR/usr/lib/neon-kakeibo/node"
cp -a dist server shared node_modules package.json "$APPDIR/usr/lib/neon-kakeibo/app/"
cp public/icon-256.png "$APPDIR/usr/share/icons/hicolor/256x256/apps/neon-kakeibo.png"
cp public/icon-256.png "$APPDIR/neon-kakeibo.png"
ln -sf neon-kakeibo.png "$APPDIR/.DirIcon"

if command -v strip >/dev/null 2>&1; then
  strip --strip-unneeded "$APPDIR/usr/lib/neon-kakeibo/node" 2>/dev/null || true
fi

cat > "$APPDIR/usr/bin/neon-kakeibo" <<'LAUNCHER'
#!/bin/sh
set -eu
if [ -n "${APPDIR:-}" ]; then
  APP_HOME="$APPDIR/usr/lib/neon-kakeibo"
else
  APP_HOME="/opt/neon-kakeibo"
fi
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
mkdir -p "$DATA_HOME/NeonKakeibo"
export NEON_KAKEIBO_DATA_DIR="$DATA_HOME/NeonKakeibo"
export NODE_ENV=production
export HOST=127.0.0.1
export PORT="${NEON_KAKEIBO_PORT:-0}"
export NEON_KAKEIBO_OPEN_BROWSER=1
cd "$APP_HOME/app"
exec "$APP_HOME/node" --import tsx server/index.ts
LAUNCHER
chmod 755 "$APPDIR/usr/bin/neon-kakeibo"

cat > "$APPDIR/AppRun" <<'APPRUN'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
export APPDIR="$HERE"
exec "$HERE/usr/bin/neon-kakeibo" "$@"
APPRUN
chmod 755 "$APPDIR/AppRun"

cat > "$APPDIR/neon-kakeibo.desktop" <<'DESKTOP'
[Desktop Entry]
Name=Neon Kakeibo
Comment=Gestión local de gastos personales
Exec=AppRun
Icon=neon-kakeibo
Terminal=false
Type=Application
Categories=Office;Finance;
DESKTOP
cp "$APPDIR/neon-kakeibo.desktop" "$APPDIR/usr/share/applications/neon-kakeibo.desktop"

cp -a "$APPDIR/usr/lib/neon-kakeibo/." "$DEB_ROOT/opt/neon-kakeibo/"
cp "$APPDIR/usr/bin/neon-kakeibo" "$DEB_ROOT/usr/bin/neon-kakeibo"
cat > "$DEB_ROOT/usr/share/applications/neon-kakeibo.desktop" <<'DESKTOP'
[Desktop Entry]
Name=Neon Kakeibo
Comment=Gestión local de gastos personales
Exec=neon-kakeibo
Icon=neon-kakeibo
Terminal=false
Type=Application
Categories=Office;Finance;
DESKTOP
cp "$APPDIR/usr/share/icons/hicolor/256x256/apps/neon-kakeibo.png" \
  "$DEB_ROOT/usr/share/icons/hicolor/256x256/apps/neon-kakeibo.png"
cat > "$DEB_ROOT/DEBIAN/control" <<CONTROL
Package: neon-kakeibo
Version: $VERSION
Section: office
Priority: optional
Architecture: $ARCH
Depends: libc6, libstdc++6, xdg-utils
Maintainer: Neon Kakeibo
Description: Libreta local de gastos personales
 Control mensual de ingresos, gastos, efectivo y transferencia.
CONTROL

mkdir -p "$ARTIFACT_DIR"
dpkg-deb --build --root-owner-group -Zxz -z9 "$DEB_ROOT" \
  "$ARTIFACT_DIR/NeonKakeibo-${VERSION}-${ARCH}.deb"

if [[ "${SKIP_APPIMAGE:-0}" != "1" ]]; then
  APPIMAGETOOL_BIN="${APPIMAGETOOL:-$(command -v appimagetool || true)}"
  if [[ -z "$APPIMAGETOOL_BIN" ]]; then
    echo "Falta appimagetool; define APPIMAGETOOL o SKIP_APPIMAGE=1." >&2
    exit 1
  fi
  ARCH="${APPIMAGE_ARCH:-x86_64}" "$APPIMAGETOOL_BIN" "$APPDIR" \
    "$ARTIFACT_DIR/NeonKakeibo-${VERSION}-${APPIMAGE_ARCH:-x86_64}.AppImage"
  chmod +x "$ARTIFACT_DIR/NeonKakeibo-${VERSION}-${APPIMAGE_ARCH:-x86_64}.AppImage"
fi

ls -lh "$ARTIFACT_DIR"/NeonKakeibo-${VERSION}-*
echo "Linux packages created in $ARTIFACT_DIR"
