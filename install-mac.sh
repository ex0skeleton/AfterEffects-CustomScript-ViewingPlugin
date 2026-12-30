#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT_SRC="$SCRIPT_DIR/com.nmohammad.customscript"
EXT_DST="$HOME/Library/Application Support/Adobe/CEP/extensions/com.nmohammad.customscript"

mkdir -p "$HOME/Library/Application Support/Adobe/CEP/extensions"
rm -rf "$EXT_DST"
cp -R "$EXT_SRC" "$EXT_DST"

for ver in CSXS.9 CSXS.10 CSXS.11 CSXS.12 CSXS.13; do
  defaults write "com.adobe.$ver" PlayerDebugMode 1
done

echo ""
echo "Installed Custom Script extension to:"
echo "  $EXT_DST"
echo ""
echo "Next steps:"
echo "  1. Restart Adobe After Effects."
echo "  2. Open: Window -> Extensions -> Custom Script"
