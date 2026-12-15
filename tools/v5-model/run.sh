#!/usr/bin/env bash
# Run from repository root in an environment matching tools/ai/reproduce.sh.
# Arg 1 is the verified training data directory produced by that script.
# Optional arg 2 is a separate JSONL holdout [text,lang,2,y,generator,domain].
set -euo pipefail
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
src=$PWD/tools
tmp=$(mktemp -d)
trap 'rm -f "$tmp/base" "$tmp/extra"; rmdir "$tmp"' EXIT
(cd "$1"; python "$src/ai/prepare.py" | node "$src/v5-model/fragments.cjs") > "$tmp/base"
if [[ $# -ge 2 ]]; then
 node "$src/v5-model/fragments.cjs" < "$2" > "$tmp/extra"
 python "$src/v5-model/experiment.py" "$tmp/base" "$tmp/extra"
else
 python "$src/v5-model/experiment.py" "$tmp/base"
fi
