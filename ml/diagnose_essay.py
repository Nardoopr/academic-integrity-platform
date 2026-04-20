"""
Diagnose essay ONNX model:
1. Load ONNX model directly
2. Tokenize two samples (human + AI) using the exact tokenizer shipped with app
3. Compare: with special tokens ([CLS]/[SEP]) vs without
4. Print logits and P(AI) for each case

This isolates whether the bug is in:
  (a) the ONNX model itself (both Python paths give wrong results)
  (b) Java tokenization missing [CLS]/[SEP] (only "without special tokens" is wrong)
"""
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = ROOT / "src/main/resources/models/essay_model.onnx"
TOK_DIR = ROOT / "src/main/resources/models/essay_tokenizer"

HUMAN_TEXT = (
    "Medicine is the science and practice of caring for a patient, managing "
    "the diagnosis, prognosis, prevention, treatment, palliation of their "
    "injury or disease, and promoting their health. Medicine encompasses a "
    "variety of health care practices evolved to maintain and restore health "
    "by the prevention and treatment of illness."
)

AI_TEXT = (
    "In the ever-evolving field of medicine, healthcare professionals play a "
    "crucial role in improving patient outcomes. By leveraging cutting-edge "
    "technology and evidence-based practices, modern medicine offers a wide "
    "range of solutions to address various health conditions. Furthermore, "
    "continuous research and innovation are essential to enhance the quality "
    "of care provided to patients. In conclusion, medicine remains a vital "
    "discipline that significantly impacts the well-being of individuals and "
    "communities alike."
)


def softmax(x):
    e = np.exp(x - np.max(x))
    return e / e.sum()


def run_inference(sess, ids, attn):
    ids = np.array([ids], dtype=np.int64)
    attn = np.array([attn], dtype=np.int64)
    outs = sess.run(None, {"input_ids": ids, "attention_mask": attn})
    logits = outs[0][0]
    probs = softmax(logits)
    return logits, probs


def main():
    print(f"Model: {MODEL_PATH}  exists={MODEL_PATH.exists()}")
    print(f"Tokenizer dir: {TOK_DIR}  exists={TOK_DIR.exists()}")
    print()

    # Tokenizer config
    cfg = json.loads((TOK_DIR / "tokenizer_config.json").read_text(encoding="utf-8"))
    print("tokenizer_config.json keys:", list(cfg.keys()))
    print("model_max_length:", cfg.get("model_max_length"))
    print()

    tok = AutoTokenizer.from_pretrained(str(TOK_DIR))
    print("tokenizer class:", type(tok).__name__)
    print("CLS id:", tok.cls_token_id, "SEP id:", tok.sep_token_id, "PAD id:", tok.pad_token_id)
    print()

    sess = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])
    print("ONNX inputs:", [i.name for i in sess.get_inputs()])
    print("ONNX outputs:", [o.name for o in sess.get_outputs()])
    print()

    for label, text in [("HUMAN (Wikipedia)", HUMAN_TEXT), ("AI (GPT-ish)", AI_TEXT)]:
        print(f"=== {label} ===")
        # With special tokens (default HuggingFace)
        enc_full = tok(text, truncation=True, max_length=256, add_special_tokens=True)
        # Without special tokens (mimics what DJL may do if not configured)
        enc_raw = tok(text, truncation=True, max_length=256, add_special_tokens=False)

        print(f"with [CLS]/[SEP]: len={len(enc_full['input_ids'])}, first5={enc_full['input_ids'][:5]}, last5={enc_full['input_ids'][-5:]}")
        print(f"without special:  len={len(enc_raw['input_ids'])}, first5={enc_raw['input_ids'][:5]}, last5={enc_raw['input_ids'][-5:]}")

        logits_full, probs_full = run_inference(sess, enc_full["input_ids"], enc_full["attention_mask"])
        logits_raw, probs_raw = run_inference(sess, enc_raw["input_ids"], enc_raw["attention_mask"])

        print(f"  WITH special:    logits={logits_full}  P(human)={probs_full[0]:.4f}  P(AI)={probs_full[1]:.4f}")
        print(f"  WITHOUT special: logits={logits_raw}  P(human)={probs_raw[0]:.4f}  P(AI)={probs_raw[1]:.4f}")
        print()


if __name__ == "__main__":
    main()
