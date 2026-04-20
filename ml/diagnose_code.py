"""
Diagnose code ONNX model (TF-IDF + LogReg):
1. Load ONNX model directly
2. Run against real test.csv samples (control)
3. Run against realistic user inputs: human GitHub-style vs ChatGPT-style Python

This mirrors diagnose_essay*.py. Prints P(AI) for each sample.
"""
import csv
import random
from pathlib import Path
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/code_model.onnx"
TEST = ROOT / "ml/data/processed/code/test.csv"


HUMAN_CODE_1 = """
def fibonacci(n):
    if n < 2:
        return n
    a, b = 0, 1
    for _ in range(n - 1):
        a, b = b, a + b
    return b


print(fibonacci(10))
"""

HUMAN_CODE_2 = """
# simple script I wrote to clean up duplicates in a csv
import sys, csv

seen = set()
out = []
with open(sys.argv[1]) as f:
    for row in csv.reader(f):
        key = tuple(row)
        if key in seen:
            continue
        seen.add(key)
        out.append(row)

with open(sys.argv[2], 'w', newline='') as f:
    csv.writer(f).writerows(out)
print(f'wrote {len(out)} rows')
"""

AI_CODE_1 = """
def calculate_factorial(n):
    \"\"\"
    Calculate the factorial of a given number n.

    Parameters:
    n (int): The non-negative integer whose factorial is to be calculated.

    Returns:
    int: The factorial of the input number.
    \"\"\"
    if n < 0:
        raise ValueError("Factorial is not defined for negative numbers")
    if n == 0 or n == 1:
        return 1
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result


if __name__ == "__main__":
    number = 5
    print(f"The factorial of {number} is {calculate_factorial(number)}")
"""

AI_CODE_2 = """
def remove_duplicates_from_csv(input_file: str, output_file: str) -> None:
    \"\"\"
    Removes duplicate rows from a CSV file and writes the unique rows to a new file.

    Parameters:
    input_file (str): Path to the input CSV file.
    output_file (str): Path to the output CSV file where unique rows will be written.

    Returns:
    None
    \"\"\"
    import csv

    seen_rows = set()
    unique_rows = []

    with open(input_file, 'r', newline='', encoding='utf-8') as infile:
        reader = csv.reader(infile)
        for row in reader:
            row_tuple = tuple(row)
            if row_tuple not in seen_rows:
                seen_rows.add(row_tuple)
                unique_rows.append(row)

    with open(output_file, 'w', newline='', encoding='utf-8') as outfile:
        writer = csv.writer(outfile)
        writer.writerows(unique_rows)

    print(f"Successfully wrote {len(unique_rows)} unique rows to {output_file}.")
"""


def softmax(x):
    e = np.exp(x - np.max(x))
    return e / e.sum()


INPUT_NAME = None


def run(sess, text):
    global INPUT_NAME
    if INPUT_NAME is None:
        INPUT_NAME = sess.get_inputs()[0].name
    arr = np.array([[text]], dtype=object)
    outs = sess.run(None, {INPUT_NAME: arr})
    # skl2onnx pipeline outputs: label, probabilities
    # Find probabilities output
    for o in outs:
        if isinstance(o, (list, np.ndarray)):
            arr_o = np.asarray(o)
            if arr_o.ndim == 2 and arr_o.shape[-1] == 2:
                return float(arr_o[0, 1])  # P(AI)
    # Fallback: assume last output
    return float(np.asarray(outs[-1])[0, 1])


def main():
    print(f"Model: {MODEL}  exists={MODEL.exists()}")
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    print("inputs:", [(i.name, i.type) for i in sess.get_inputs()])
    print("outputs:", [(o.name, o.type) for o in sess.get_outputs()])
    print()

    # 1) Control: real test set
    if TEST.exists():
        rows = list(csv.DictReader(open(TEST, encoding="utf-8")))
        random.seed(42)
        h = [r for r in rows if r["label"] == "0"]
        a = [r for r in rows if r["label"] == "1"]
        sample = random.sample(h, 10) + random.sample(a, 10)
        correct = 0
        p_by_class = {"0": [], "1": []}
        for r in sample:
            p_ai = run(sess, r["code"])
            pred = 1 if p_ai >= 0.5 else 0
            ok = pred == int(r["label"])
            correct += ok
            p_by_class[r["label"]].append(p_ai)
        print(f"Test set sample: {correct}/{len(sample)} correct")
        print(f"  mean P(AI) | true human: {np.mean(p_by_class['0']):.3f}")
        print(f"  mean P(AI) | true AI:    {np.mean(p_by_class['1']):.3f}")
        print()

    # 2) Realistic user-style inputs
    samples = [
        ("HUMAN_CODE_1 (simple fib)", HUMAN_CODE_1),
        ("HUMAN_CODE_2 (csv dedup script)", HUMAN_CODE_2),
        ("AI_CODE_1 (factorial with docstring)", AI_CODE_1),
        ("AI_CODE_2 (csv dedup with docstring)", AI_CODE_2),
    ]
    for name, text in samples:
        p_ai = run(sess, text)
        print(f"{name}: P(AI) = {p_ai:.3f}")


if __name__ == "__main__":
    main()
