#!/bin/bash
# Restores the symlinks and ~/Library store needed to build EV Navigator on iOS.
#
# Why this exists:
#   The project lives on ~/Desktop (iCloud Drive). iCloud tags new files with
#   com.apple.fileprovider.fpfs#P which codesign rejects. The fix is to keep
#   the ExpoModulesJSI xcframework and its build cache in ~/Library (not
#   iCloud-synced) and symlink them from node_modules.
#
#   Run this once after a fresh clone or if npm install overwrites the symlinks.
#   You do NOT need to run it after a reboot — ~/Library persists.

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PACKAGE_DIR="$PROJECT_DIR/node_modules/expo-modules-jsi/apple"
XCFW_LINK="$PACKAGE_DIR/Products/ExpoModulesJSI.xcframework"
DERIVED_LINK="$PACKAGE_DIR/.DerivedData"
STORE="$HOME/Library/ev-navigator-xcfw"
XCFW_STORE="$STORE/ExpoModulesJSI.xcframework"
DERIVED_STORE="$STORE/DerivedData"

echo "→ EV Navigator build environment restore"
echo "  Project : $PROJECT_DIR"
echo "  Store   : $STORE"
echo ""

# ── Step 1: Ensure ~/Library store exists ──────────────────────────────────────
mkdir -p "$DERIVED_STORE"

if [ ! -d "$XCFW_STORE" ]; then
  echo "xcframework not found in ~/Library — recovering..."

  # Case A: the symlink still resolves (e.g. /tmp not yet cleared after reboot)
  if [ -L "$XCFW_LINK" ] && [ -d "$XCFW_LINK" ]; then
    echo "  Copying from existing symlink target: $(readlink "$XCFW_LINK")"
    cp -a "$(readlink "$XCFW_LINK")" "$XCFW_STORE"

  # Case B: node_modules has the real directory (npm install overwrote the symlink)
  elif [ -d "$XCFW_LINK" ] && [ ! -L "$XCFW_LINK" ]; then
    echo "  Moving real directory to ~/Library..."
    mv "$XCFW_LINK" "$XCFW_STORE"

  # Case C: nothing usable — reinstall the package to get a fresh xcframework
  else
    echo "  No xcframework found. Reinstalling expo-modules-jsi..."
    rm -f "$XCFW_LINK"
    cd "$PROJECT_DIR"
    npm install --ignore-scripts expo-modules-jsi 2>&1 | tail -3
    if [ -d "$XCFW_LINK" ] && [ ! -L "$XCFW_LINK" ]; then
      mv "$XCFW_LINK" "$XCFW_STORE"
    else
      echo "ERROR: Could not recover xcframework."
      echo "Run: cd '$PROJECT_DIR' && npm install"
      exit 1
    fi
  fi

  # Strip any iCloud xattr that snuck in during the copy
  xattr -cr "$XCFW_STORE" 2>/dev/null || true
  echo "  ✓ xcframework stored in ~/Library"
fi

# ── Step 2: Create / refresh symlinks ─────────────────────────────────────────
rm -f "$XCFW_LINK"
ln -s "$XCFW_STORE" "$XCFW_LINK"
echo "✓ xcframework → $XCFW_STORE"

rm -f "$DERIVED_LINK"
ln -s "$DERIVED_STORE" "$DERIVED_LINK"
echo "✓ DerivedData  → $DERIVED_STORE"

echo ""
echo "Done. Run: npx expo run:ios"
