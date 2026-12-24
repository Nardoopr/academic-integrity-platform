#!/usr/bin/env bash
# Downloads the ONNX models and tokenizers from GitHub Releases and verifies them.
set -euo pipefail

TAG="${MODELS_TAG:-models-v4}"
BASE="https://github.com/Nardoopr/academic-integrity-platform/releases/download/${TAG}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/src/main/resources/models"
FILES=(essay_model.onnx gpt2_lm.onnx code_model.onnx tokenizers.tar.gz)

mkdir -p "$DEST"
cd "$DEST"
for f in "${FILES[@]}"; do
  echo "Downloading $f"
  curl -fL --retry 3 -o "$f" "$BASE/$f" || {
    rm -f "$f"
    echo "Could not download $f from release $TAG. The app still runs without models, with detection off." >&2
    exit 1
  }
done

if command -v sha256sum >/dev/null; then SHA=(sha256sum -c -); else SHA=(shasum -a 256 -c -); fi
"${SHA[@]}" <<'SUMS'
bbbabfc888918ef296a6628ee06cfdac713594a8575de01f599f6624d37ba89f  essay_model.onnx
4d2e05a1c2eaf835027554d30d0941603b0189fbd924e80bab780ad930c5d471  gpt2_lm.onnx
3353fa8ac412e85effae4cb15391d37ff67523f84279fa3007716cb3bf433071  code_model.onnx
a87d0530c4296861bef28ed35a16e5dfb8a22ce98115cdc8936f2bec887a09f6  tokenizers.tar.gz
SUMS

tar -xzf tokenizers.tar.gz
rm tokenizers.tar.gz
echo "Models are ready in $DEST"
