"""
Экспорт GPT-2 124M (causal LM) в ONNX int8 для perplexity-канала детекции.

Канал считает Fast-DetectGPT-style discrepancy по токенам: насколько
log-probability реальных токенов текста отклоняется от ожидаемой
log-probability под распределением самой LM. Это сигнал, ортогональный
стилевому BERT-классификатору.

Выход:
  src/main/resources/models/gpt2_lm.onnx        (int8, ~120-170MB)
  src/main/resources/models/gpt2_tokenizer/     (tokenizer.json без truncation)

Запуск: ml/.venv/Scripts/python.exe ml/export/export_gpt2_lm_to_onnx.py
"""
import json
import shutil
import tempfile
from pathlib import Path

import onnx
from onnxruntime.quantization import QuantType, quantize_dynamic
from optimum.onnxruntime import ORTModelForCausalLM
from transformers import AutoTokenizer

MODEL_NAME = "gpt2"  # 124M
ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = ROOT.parent
TARGET_MODELS = PROJECT_ROOT / "src" / "main" / "resources" / "models"
TARGET_MODEL_FILE = TARGET_MODELS / "gpt2_lm.onnx"
TARGET_TOKENIZER = TARGET_MODELS / "gpt2_tokenizer"

# Java-инференс работает на onnxruntime 1.18 (max IR version 10);
# свежий пакет onnx может сериализовать IR 11+ — принудительно понижаем.
MAX_IR_VERSION = 10

TARGET_MODELS.mkdir(parents=True, exist_ok=True)

print(f"Export {MODEL_NAME} -> ONNX (no KV-cache, single-pass scoring)...")
ort_model = ORTModelForCausalLM.from_pretrained(
    MODEL_NAME, export=True, use_cache=False, use_io_binding=False
)
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)

with tempfile.TemporaryDirectory() as tmp:
    tmp_dir = Path(tmp)
    ort_model.save_pretrained(tmp_dir)
    fp32_path = next(tmp_dir.glob("*.onnx"))
    print(f"  fp32: {fp32_path.name} ({fp32_path.stat().st_size / 1e6:.0f} MB)")

    model = onnx.load(str(fp32_path))
    print(f"  inputs:  {[i.name for i in model.graph.input]}")
    print(f"  outputs: {[o.name for o in model.graph.output]}")
    print(f"  ir_version={model.ir_version}, opset={[o.version for o in model.opset_import]}")

    int8_path = tmp_dir / "model_int8.onnx"
    # MatMul/Gemm/Gather int8: Gather добавлен, чтобы ужать embedding-матрицы
    quantize_dynamic(
        str(fp32_path),
        str(int8_path),
        weight_type=QuantType.QInt8,
        op_types_to_quantize=["MatMul", "Gemm", "Gather"],
        extra_options={"EnableSubgraph": True},
    )

    q = onnx.load(str(int8_path))
    if q.ir_version > MAX_IR_VERSION:
        print(f"  ir_version {q.ir_version} -> {MAX_IR_VERSION} (совместимость с ORT 1.18 в Java)")
        q.ir_version = MAX_IR_VERSION
    onnx.save(q, str(TARGET_MODEL_FILE))

print(f"  [OK] {TARGET_MODEL_FILE} ({TARGET_MODEL_FILE.stat().st_size / 1e6:.0f} MB)")

# Токенизатор: только быстрый tokenizer.json (DJL) без truncation/padding
if TARGET_TOKENIZER.exists():
    shutil.rmtree(TARGET_TOKENIZER)
TARGET_TOKENIZER.mkdir(parents=True)
with tempfile.TemporaryDirectory() as tmp:
    tokenizer.save_pretrained(tmp)
    for name in ("tokenizer.json", "vocab.json", "merges.txt", "tokenizer_config.json"):
        src = Path(tmp) / name
        if src.exists():
            shutil.copy2(src, TARGET_TOKENIZER / name)

tok_json = TARGET_TOKENIZER / "tokenizer.json"
data = json.loads(tok_json.read_text(encoding="utf-8"))
changed = False
if data.get("truncation") is not None or data.get("padding") is not None:
    data["truncation"] = None
    data["padding"] = None
    changed = True
# transformers>=4.44 сериализует BPE merges как [["a","b"],...] — DJL 0.28
# (rust tokenizers 0.19) понимает только легаси-формат "a b"
merges = data.get("model", {}).get("merges")
if merges and isinstance(merges[0], list):
    data["model"]["merges"] = [" ".join(pair) for pair in merges]
    changed = True
if changed:
    tok_json.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print("  [OK] tokenizer.json нормализован (truncation/padding, legacy merges)")

print(f"  [OK] {TARGET_TOKENIZER}")

# Smoke-check: скоринг короткого текста через int8-модель
import numpy as np
import onnxruntime as ort_rt

sess = ort_rt.InferenceSession(str(TARGET_MODEL_FILE), providers=["CPUExecutionProvider"])
enc = tokenizer("The quick brown fox jumps over the lazy dog near the river bank.")
ids = np.array([enc["input_ids"]], dtype=np.int64)
attn = np.array([enc["attention_mask"]], dtype=np.int64)
feed = {"input_ids": ids}
if any(i.name == "attention_mask" for i in sess.get_inputs()):
    feed["attention_mask"] = attn
if any(i.name == "position_ids" for i in sess.get_inputs()):
    feed["position_ids"] = np.arange(ids.shape[1], dtype=np.int64)[None, :]
logits = sess.run(None, feed)[0]
print(f"  smoke: logits shape={logits.shape}, finite={np.isfinite(logits).all()}")
print("\nГотово.")
