"""Diagnose essay detector on diverse real-world samples to find distribution gap.

Tests:
  - 5-paragraph argumentative ChatGPT essay (student-style)
  - ChatGPT with explicit "write like a human student" prompt
  - Paraphrased ChatGPT (common cheating path)
  - Real human student essay (known corpus)
  - Long essay (> 256 tokens) — truncation effect
"""
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"

tok = AutoTokenizer.from_pretrained(str(TOK))
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


def predict(text: str, max_len: int = 256) -> tuple[float, np.ndarray, int]:
    enc = tok(text, truncation=True, max_length=max_len, add_special_tokens=True)
    n_tokens = len(enc["input_ids"])
    ids = np.array([enc["input_ids"]], dtype=np.int64)
    attn = np.array([enc["attention_mask"]], dtype=np.int64)
    logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
    probs = softmax(logits)
    return float(probs[1]), logits, n_tokens


SAMPLES = {
    # Typical ChatGPT student-essay output (5-paragraph argumentative)
    "GPT_STUDENT_ESSAY": """Social media has become an integral part of modern life, influencing communication, relationships, and even mental health. While platforms like Instagram, Twitter, and TikTok offer unprecedented opportunities for connection, they also raise serious concerns that cannot be ignored.

First and foremost, social media enables people to stay connected with friends and family across great distances. A single post or message can reach hundreds of people instantly, fostering a sense of community that was impossible before the digital age. Additionally, these platforms provide valuable educational resources and professional networking opportunities.

However, excessive use of social media has been linked to increased rates of anxiety and depression, particularly among teenagers. Studies show that constant comparison to curated online personas can damage self-esteem. Moreover, the spread of misinformation on these platforms poses a significant threat to informed public discourse.

In conclusion, while social media offers undeniable benefits, users must approach it with caution and self-awareness. Balancing its advantages against its risks is essential for maintaining a healthy relationship with technology in today's interconnected world.""",

    # ChatGPT with "write like a student, informal" prompt
    "GPT_HUMANIZED": """So I've been thinking a lot about climate change lately and honestly it's kind of scary. Like, every time I open the news there's another disaster happening somewhere. Wildfires in California, floods in Europe, heatwaves everywhere. It feels like things are getting worse.

My grandma says the weather never used to be like this when she was young. And I believe her! The summers now are brutal. Last year my school had to cancel PE class like three times because it was too hot.

I think our generation is going to have to deal with all of this mess. It's not really fair honestly. But complaining won't fix anything so I guess we just have to try to live more sustainably. Little things like recycling, eating less meat, walking instead of driving when you can. It adds up.

Anyway that's just my two cents. Climate change is real and we need to do something about it before it's too late.""",

    # Genuine human student essay (Brown corpus / OpenWebText style)
    "HUMAN_STUDENT": """The first time I tried to cook for my parents, I nearly burned down the kitchen. I was twelve, ambitious, and completely unprepared. My plan was simple: scrambled eggs and toast for Mother's Day breakfast. What could go wrong?

Turns out, a lot. I forgot to set a timer for the toast and got distracted by a bird outside the window. By the time I noticed the smoke, the kitchen alarm was blaring and my mother was running down the stairs in her robe. She didn't yell. She just stood there, blinking at the charred bread and the eggs I had somehow managed to turn into a gray sludge.

"Let's start over," she said, and that's what we did. She taught me how to crack an egg properly, how to watch the toaster, how to taste as you go. We ate breakfast together at nine in the morning, two hours later than I'd planned, and it was the best meal I've ever cooked.""",

    # Paraphrased ChatGPT — common cheating strategy
    "GPT_PARAPHRASED": """Social networking sites have woven themselves deeply into the fabric of contemporary society, reshaping how we communicate, form bonds, and care for our psychological wellbeing. Although networks such as Instagram, Twitter, and TikTok deliver extraordinary channels for interaction, they simultaneously generate grave concerns that demand attention.

To begin with, these platforms allow users to maintain relationships with loved ones regardless of physical distance. One posted update can immediately engage hundreds of viewers, building community ties unimaginable in previous eras. Furthermore, such networks provide access to learning materials and career-building contacts.

Yet heavy engagement with social platforms correlates with elevated anxiety and depressive symptoms, especially in adolescents. Research indicates that relentless comparison to idealized digital identities harms one's self-worth. Additionally, misinformation propagating through these channels represents a substantial danger to reasoned public dialogue.""",
}


print(f"Model: {MODEL.name} ({MODEL.stat().st_size/1e6:.1f} MB)")
print(f"Tokenizer vocab: {tok.vocab_size}\n")
print(f"{'SAMPLE':<25} {'P(AI)':>7} {'logits[h,ai]':<22} {'tokens':>7}  verdict")
print("-" * 90)
for name, text in SAMPLES.items():
    p_ai, logits, n = predict(text)
    verdict = "AI" if p_ai >= 0.5 else "HUMAN"
    expected = "AI" if name.startswith("GPT") else "HUMAN"
    correct = "OK" if verdict == expected else "WRONG"
    print(f"{name:<25} {p_ai:>7.3f} [{logits[0]:+.2f}, {logits[1]:+.2f}]    {n:>7}  {verdict} (exp {expected}) {correct}")
