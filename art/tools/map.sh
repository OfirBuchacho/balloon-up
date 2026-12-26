#!/bin/bash
# bash art/tools/map.sh build gym            the model and its light -> public/models (about 5 minutes; --draft: 1 minute, --relight: only LIGHT changed)
# bash art/tools/map.sh check gym            does it sit on the colliders, is it light enough (--all: every small difference)
# bash art/tools/map.sh shoot gym            pictures from the running game -> art/.cache/gym/shots/sheet.jpg
# bash art/tools/map.sh blend gym            the same map as art/gym.blend, for opening in Blender
# bash art/tools/map.sh colliders            art/maps/*.json again, only if a builder in public/index.html changed
# bash art/tools/map.sh balloon              public/models/elements.glb
# bash art/tools/map.sh player | hand         public/models/player.glb | hand.glb, from art/player
# bash art/tools/map.sh toy cuckoo           public/models/toys/cuckoo.glb, from art/toys/cuckoo.py
set -o pipefail
cd "$(dirname "$0")/../.." || exit 1
what=$1; shift
[ -d art/.venv ] && [ -d node_modules ] || { echo "first: bash art/tools/setup.sh"; exit 1; }
PY="art/.venv/bin/python -W ignore::DeprecationWarning"
case $what in
  build)     $PY art/tools/build_map.py "$@" | grep -v '^Info: ' ;;
  check)     $PY art/tools/check_map.py "$@" ;;
  blend)     $PY art/tools/blend_map.py "$@" | grep -v '^Info: ' ;;
  balloon)   $PY art/tools/elements.py ;;
  player)    $PY art/player/build.py | grep -v '^Info: ' ;;
  hand)      $PY art/player/hand.py | grep -v '^Info: ' ;;
  toy)       $PY art/tools/build_toy.py "$@" | grep -v '^Info: ' ;;
  shoot)     node art/tools/shoot.mjs "$@" ;;
  colliders) node art/tools/colliders.mjs ;;
  *)         sed -n '2,9p' "$0"; exit 1 ;;
esac
