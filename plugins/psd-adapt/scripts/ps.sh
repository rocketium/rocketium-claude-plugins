#!/bin/bash
# Run an ExtendScript in Photoshop. Usage: ps.sh <script.jsx> <params.json>
# The params JSON is injected as PARAMS; lib.jsxinc is prepended. Prints the script's JSON result.
DIR=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp "${TMPDIR:-/tmp}/psdadapt.XXXXXX")
{ printf 'var PARAMS = %s;\n' "$(cat "$2")"; cat "$DIR/lib.jsxinc" "$1"; } > "$TMP"
osascript -e "with timeout of 1200 seconds" \
  -e "tell application id \"com.adobe.Photoshop\" to do javascript (read POSIX file \"$TMP\" as «class utf8»)" \
  -e "end timeout"
CODE=$?
rm -f "$TMP"
exit $CODE
