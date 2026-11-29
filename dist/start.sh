#!/bin/sh
# Full Table: starts a small local server so the microphone and sign importer work.
cd "$(dirname "$0")" || exit 1
PORT=8000
if [ ! -f index.html ]; then echo "[!] index.html not found. Unzip the whole folder first."; exit 1; fi
if command -v python3 >/dev/null 2>&1; then CMD="python3 -m http.server $PORT"
elif command -v python >/dev/null 2>&1; then CMD="python -m http.server $PORT"
elif command -v npx >/dev/null 2>&1; then CMD="npx --yes serve -l $PORT ."
else echo "[!] Need Python 3 (or Node.js). Ubuntu/Debian: sudo apt install python3"; exit 1; fi
URL="http://localhost:$PORT"
echo "Open in Google Chrome or Edge: $URL"
echo "(Firefox and Chromium have no Greek speech recognition. Keep this terminal open.)"
( sleep 2
  for b in google-chrome google-chrome-stable microsoft-edge; do
    if command -v $b >/dev/null 2>&1; then $b "$URL" >/dev/null 2>&1 & exit 0; fi
  done
  command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1 ) &
exec $CMD
