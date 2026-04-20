"""
Экспорт sklearn pipeline (TF-IDF + LogReg) в ONNX через skl2onnx.
Весь pipeline — включая токенизацию и TF-IDF — упаковывается в один .onnx файл,
чтобы Java-сервис передавал только сырую строку кода.
"""
from pathlib import Path
import joblib
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import StringTensorType

ROOT = Path(__file__).resolve().parents[1]
PIPELINE = ROOT / "runs" / "code_logreg" / "pipeline.joblib"
PROJECT_ROOT = ROOT.parent
TARGET = PROJECT_ROOT / "src" / "main" / "resources" / "models" / "code_model.onnx"

if not PIPELINE.exists():
    raise SystemExit(f"Не найден pipeline: {PIPELINE}\nСначала train_code_logreg.py")

TARGET.parent.mkdir(parents=True, exist_ok=True)

print("Загружаю pipeline...")
pipe = joblib.load(PIPELINE)

print("Конвертирую в ONNX...")
initial_type = [("code_input", StringTensorType([None, 1]))]
onnx_model = convert_sklearn(
    pipe,
    initial_types=initial_type,
    target_opset=17,
    options={id(pipe): {"zipmap": False}},  # обычный массив вероятностей, не zipmap
)

with open(TARGET, "wb") as f:
    f.write(onnx_model.SerializeToString())

print(f"[OK] {TARGET}")
print(f"Размер: {TARGET.stat().st_size / 1024:.1f} KB")
