#!/bin/bash
# Once per machine (Linux, or a cloud conversation): what the map tools and the tests need. Playing the game needs none of it.
set -e
cd "$(dirname "$0")/../.."

echo "1/3 the game and the tests"
npm install --no-audit --no-fund --loglevel=error
npm install --prefix tests --no-audit --no-fund --loglevel=error

echo "2/3 a browser without a window"
if ! node tests/browser.mjs; then
  npm install --prefix tests --no-save --no-audit --no-fund --loglevel=error playwright
  (cd tests && npx playwright install --with-deps chromium)
  node tests/browser.mjs
fi

echo "3/3 Blender as a Python module, in art/.venv"
PY=$(command -v python3.13 || true)                       # Blender 5.3 works with Python 3.13 only
if [ -z "$PY" ]; then
  command -v uv > /dev/null || python3 -m pip install --quiet --break-system-packages uv
  uv python install 3.13
  PY=$(uv python find 3.13)
fi
[ -x art/.venv/bin/python ] || "$PY" -m venv art/.venv
art/.venv/bin/python -m pip install --quiet bpy==5.3.1 numpy==2.5.3 opencv-python-headless==5.0.0.93 rectpack==0.2.2 pyoidn==2.5.1.0
art/.venv/bin/python -c "import sys; sys.path.insert(0, 'art/tools'); import bpy, cv2, rectpack, denoise; print('Blender', bpy.app.version_string)"
echo "ready"
