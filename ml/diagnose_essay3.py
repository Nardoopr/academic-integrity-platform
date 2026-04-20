"""Test with Q&A-style AI text (matches HC3 distribution) vs essay-style."""
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"

tok = AutoTokenizer.from_pretrained(str(TOK))
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])

samples = {
    "ESSAY_AI (what user submitted)": (
        "In the ever-evolving field of medicine, healthcare professionals play a crucial role in improving patient outcomes. "
        "By leveraging cutting-edge technology and evidence-based practices, modern medicine offers a wide range of solutions "
        "to address various health conditions. Furthermore, continuous research and innovation are essential to enhance the "
        "quality of care provided to patients. In conclusion, medicine remains a vital discipline that significantly impacts "
        "the well-being of individuals and communities alike."
    ),
    "QA_AI (HC3-like style)": (
        "Medicine is a broad field that encompasses the science and practice of diagnosing, treating, and preventing diseases "
        "and injuries. It involves a variety of healthcare practices that have evolved over time to maintain and improve human "
        "health. There are many different branches of medicine, including internal medicine, surgery, pediatrics, psychiatry, "
        "and many more. Medical professionals, such as doctors, nurses, and pharmacists, work together to provide care to patients. "
        "The goal of medicine is to help people live longer, healthier lives by addressing their physical and mental well-being."
    ),
    "HUMAN_WIKI": (
        "Medicine is the science and practice of caring for a patient, managing the diagnosis, prognosis, prevention, "
        "treatment, palliation of their injury or disease, and promoting their health. Medicine encompasses a variety of "
        "health care practices evolved to maintain and restore health by the prevention and treatment of illness."
    ),
}


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


for name, text in samples.items():
    enc = tok(text, truncation=True, max_length=256, add_special_tokens=True)
    ids = np.array([enc["input_ids"]], dtype=np.int64)
    attn = np.array([enc["attention_mask"]], dtype=np.int64)
    logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
    probs = softmax(logits)
    print(f"{name}: P(AI)={probs[1]:.3f}  logits={logits}")
