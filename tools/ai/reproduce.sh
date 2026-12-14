#!/usr/bin/env bash
# Run from repository root with Python 3.12, numpy 2.3.5, pyarrow 19.0.1,
# pandas 2.2.3, scipy 1.17.0, scikit-learn 1.8.0 and Node 24.
set -euo pipefail
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
base=https://huggingface.co/datasets
src="$PWD/tools/ai"
data=$(mktemp -d)
(
    cd "$data"
    for split in train validation; do
        curl --fail --location --retry 2 "$base/RussianNLP/coat/resolve/a2698e9e441144d39bedbc1d5812bb6351102d06/authorship/$split-00000-of-00001.parquet" -o "$split.parquet"
    done
    mage="$base/yaful/MAGE/resolve/342663f0a2b775455c023f5d36a1341ff0ec5402"
    curl --fail --location --retry 2 "$mage/valid.csv" -o valid.csv
    curl --fail --location --retry 2 "$mage/test.csv" -o mage.csv
    sha256sum --check <<'HASH'
5191d191d96c3312a81ad0202477080e560bda919a9946b03d0121f2d0e99e78  train.parquet
b98c5b6027ac3ea8bbbcbf45f425e338ed57305d627e998729f5910e7e6ee53e  validation.parquet
dcb8a8a8de1459d382ac2da5e0f1c39452e8bc47d186d7393f3ed4308f762ac7  mage.csv
005e200957a4da551c8ac37079f43811db9c32f5141e3bdabb1caa257588691f  valid.csv
HASH
    python "$src/prepare.py" | node "$src/encode.cjs" > arrays
)
python "$src/train.py" < "$data/arrays"
echo "Local training inputs in $data"
