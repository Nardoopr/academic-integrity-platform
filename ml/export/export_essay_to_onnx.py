"""
Экспорт обученного DistilBERT в ONNX через Optimum + копирование токенизатора
в src/main/resources/models/ для Spring Boot приложения.

  python export_essay_to_onnx.py [--model-dir path/to/runs/essay_bert_v4/final]
"""
import argparse
import shutil
from pathlib import Path
from optimum.onnxruntime import ORTModelForSequenceClassification
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]

_ap = argparse.ArgumentParser()
_ap.add_argument("--model-dir", default=str(ROOT / "runs" / "essay_bert" / "final"))
_args = _ap.parse_args()
MODEL_DIR = Path(_args.model_dir)
PROJECT_ROOT = ROOT.parent
TARGET_MODELS = PROJECT_ROOT / "src" / "main" / "resources" / "models"
TARGET_MODEL_FILE = TARGET_MODELS / "essay_model.onnx"
TARGET_TOKENIZER = TARGET_MODELS / "essay_tokenizer"

if not MODEL_DIR.exists():
    raise SystemExit(f"Не найдена обученная модель: {MODEL_DIR}\nСначала train_essay_bert.py")

TARGET_MODELS.mkdir(parents=True, exist_ok=True)

print("Export DistilBERT -> ONNX ...")
ort_model = ORTModelForSequenceClassification.from_pretrained(
    str(MODEL_DIR), export=True
)
tokenizer = AutoTokenizer.from_pretrained(str(MODEL_DIR))

# Optimum сохраняет в директорию
tmp_out = ROOT / "runs" / "essay_bert" / "onnx"
ort_model.save_pretrained(str(tmp_out))
tokenizer.save_pretrained(str(tmp_out))

# Копируем model.onnx → essay_model.onnx
src_onnx = tmp_out / "model.onnx"
if not src_onnx.exists():
    # иногда файл называется иначе
    candidates = list(tmp_out.glob("*.onnx"))
    if not candidates:
        raise SystemExit(f"ONNX файл не найден в {tmp_out}")
    src_onnx = candidates[0]

shutil.copy2(src_onnx, TARGET_MODEL_FILE)
print(f"  [OK] {TARGET_MODEL_FILE}")

# Копируем токенизатор (tokenizer.json достаточно для DJL HuggingFace tokenizers)
if TARGET_TOKENIZER.exists():
    shutil.rmtree(TARGET_TOKENIZER)
TARGET_TOKENIZER.mkdir(parents=True)
for name in ("tokenizer.json", "vocab.txt", "special_tokens_map.json", "tokenizer_config.json"):
    src = tmp_out / name
    if src.exists():
        shutil.copy2(src, TARGET_TOKENIZER / name)

# КРИТИЧНО: убираем встроенный truncation (max_length=384) из tokenizer.json.
# Иначе DJL в Java обрезает текст до 384 токенов ДО chunk-and-aggregate и
# длинные эссе анализируются только по началу. Java дополнительно защищён
# optTruncation(false), но экспортируем сразу чистый артефакт.
import json

tok_json = TARGET_TOKENIZER / "tokenizer.json"
if tok_json.exists():
    data = json.loads(tok_json.read_text(encoding="utf-8"))
    if data.get("truncation") is not None or data.get("padding") is not None:
        data["truncation"] = None
        data["padding"] = None
        tok_json.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        print("  [OK] truncation/padding убраны из tokenizer.json")

print(f"  [OK] {TARGET_TOKENIZER}")
print("\nГотово. Spring Boot теперь может загрузить модель из classpath:models/")
