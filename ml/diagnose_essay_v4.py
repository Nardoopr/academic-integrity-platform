"""Acceptance gate for essay_model v3. Tests both 384-token single-pass
and chunk-and-aggregate inference. Exits non-zero on any failure."""
import sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"

tok = AutoTokenizer.from_pretrained(str(TOK))
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])

WINDOW = 384
STRIDE = 320


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


def predict_single(text: str) -> float:
    enc = tok(text, truncation=True, max_length=WINDOW, add_special_tokens=True)
    ids = np.array([enc["input_ids"]], dtype=np.int64)
    attn = np.array([enc["attention_mask"]], dtype=np.int64)
    logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
    return float(softmax(logits)[1])


def predict_chunked(text: str) -> tuple[float, list[float]]:
    enc = tok(text, add_special_tokens=False)
    ids_all = enc["input_ids"]
    cls, sep = tok.cls_token_id, tok.sep_token_id
    scores = []
    i = 0
    while i < len(ids_all):
        window = ids_all[i : i + WINDOW - 2]
        ids = [cls] + window + [sep]
        attn = [1] * len(ids)
        ids_np = np.array([ids], dtype=np.int64)
        attn_np = np.array([attn], dtype=np.int64)
        logits = sess.run(None, {"input_ids": ids_np, "attention_mask": attn_np})[0][0]
        scores.append(float(softmax(logits)[1]))
        if i + WINDOW - 2 >= len(ids_all):
            break
        i += STRIDE
    if not scores:
        return 0.0, []
    s = np.array(scores)
    trim = int(len(s) * 0.1)
    trimmed = np.sort(s)[trim : len(s) - trim] if len(s) > 2 else s
    doc = 0.6 * trimmed.mean() + 0.4 * s.max()
    return float(doc), scores


GPT_STUDENT = """Social media has become an integral part of modern life, influencing communication, relationships, and even mental health. While platforms like Instagram, Twitter, and TikTok offer unprecedented opportunities for connection, they also raise serious concerns that cannot be ignored.

First and foremost, social media enables people to stay connected with friends and family across great distances. A single post or message can reach hundreds of people instantly, fostering a sense of community that was impossible before the digital age. Additionally, these platforms provide valuable educational resources and professional networking opportunities.

However, excessive use of social media has been linked to increased rates of anxiety and depression, particularly among teenagers. Studies show that constant comparison to curated online personas can damage self-esteem. Moreover, the spread of misinformation on these platforms poses a significant threat to informed public discourse.

In conclusion, while social media offers undeniable benefits, users must approach it with caution and self-awareness. Balancing its advantages against its risks is essential for maintaining a healthy relationship with technology in today's interconnected world."""

GPT_HUMANIZED = """So I've been thinking a lot about climate change lately and honestly it's kind of scary. Like, every time I open the news there's another disaster happening somewhere. Wildfires in California, floods in Europe, heatwaves everywhere. It feels like things are getting worse.

My grandma says the weather never used to be like this when she was young. And I believe her! The summers now are brutal. Last year my school had to cancel PE class like three times because it was too hot.

I think our generation is going to have to deal with all of this mess. It's not really fair honestly. But complaining won't fix anything so I guess we just have to try to live more sustainably. Little things like recycling, eating less meat, walking instead of driving when you can. It adds up.

Anyway that's just my two cents. Climate change is real and we need to do something about it before it's too late."""

HUMAN_STUDENT = """The first time I tried to cook for my parents, I nearly burned down the kitchen. I was twelve, ambitious, and completely unprepared. My plan was simple: scrambled eggs and toast for Mother's Day breakfast. What could go wrong?

Turns out, a lot. I forgot to set a timer for the toast and got distracted by a bird outside the window. By the time I noticed the smoke, the kitchen alarm was blaring and my mother was running down the stairs in her robe. She didn't yell. She just stood there, blinking at the charred bread and the eggs I had somehow managed to turn into a gray sludge.

"Let's start over," she said, and that's what we did. She taught me how to crack an egg properly, how to watch the toaster, how to taste as you go. We ate breakfast together at nine in the morning, two hours later than I'd planned, and it was the best meal I've ever cooked."""

GPT_PARAPHRASED = """Social networking sites have woven themselves deeply into the fabric of contemporary society, reshaping how we communicate, form bonds, and care for our psychological wellbeing. Although networks such as Instagram, Twitter, and TikTok deliver extraordinary channels for interaction, they simultaneously generate grave concerns that demand attention.

To begin with, these platforms allow users to maintain relationships with loved ones regardless of physical distance. One posted update can immediately engage hundreds of viewers, building community ties unimaginable in previous eras. Furthermore, such networks provide access to learning materials and career-building contacts.

Yet heavy engagement with social platforms correlates with elevated anxiety and depressive symptoms, especially in adolescents. Research indicates that relentless comparison to idealized digital identities harms one's self-worth. Additionally, misinformation propagating through these channels represents a substantial danger to reasoned public dialogue."""

GPT_LONG = (GPT_STUDENT + "\n\n" + GPT_PARAPHRASED) * 2

SAMPLES = [
    ("GPT_STUDENT",     GPT_STUDENT,      "AI"),
    ("GPT_HUMANIZED",   GPT_HUMANIZED,    "AI"),
    ("HUMAN_STUDENT",   HUMAN_STUDENT,    "HUMAN"),
    ("GPT_PARAPHRASED", GPT_PARAPHRASED,  "AI"),
    ("GPT_LONG",        GPT_LONG,         "AI"),
]


def main() -> int:
    failures = []
    print(f"Model: {MODEL.name} ({MODEL.stat().st_size/1e6:.1f} MB)")
    print(f"{'sample':<18} {'single':>7} {'chunked':>8}  verdict")
    print("-" * 60)
    for name, text, expected in SAMPLES:
        p_single = predict_single(text)
        p_chunk, _chunks = predict_chunked(text)
        use = p_chunk if len(text) > 2000 else p_single
        verdict = "AI" if use >= 0.5 else "HUMAN"
        ok = (expected == "AI" and use >= 0.7) or (expected == "HUMAN" and use <= 0.3)
        marker = "OK" if ok else "FAIL"
        print(f"{name:<18} {p_single:>7.3f} {p_chunk:>8.3f}  {verdict} (exp {expected}) {marker}")
        if not ok:
            failures.append(name)

    if failures:
        print(f"\n[FAIL] acceptance gate failed on: {failures}")
        return 1
    print("\n[PASS] acceptance gate green")
    return 0


if __name__ == "__main__":
    sys.exit(main())
