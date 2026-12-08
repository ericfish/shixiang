#!/bin/zsh
set -e
cd "${0:A:h}"
PYTHON_BIN="$(command -v python3)"
"$PYTHON_BIN" scripts/build_library.py
if /usr/bin/curl --silent --fail http://127.0.0.1:8765/ > /dev/null; then
  open http://127.0.0.1:8765/
  exit 0
fi
(sleep 1; open http://127.0.0.1:8765/) &
exec "$PYTHON_BIN" scripts/serve.py --port 8765
