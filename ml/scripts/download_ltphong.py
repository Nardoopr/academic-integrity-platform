"""
Download LTPhong/CSC15011_Detecting_AI-Generated_Code dataset from HuggingFace.
~500k Python code samples: 261k AI (Qwen2.5-Coder) + 238k human.
Much better for generalization than CodeSearchNet+Ollama.
"""
from pathlib import Path
from huggingface_hub import hf_hub_download

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
RAW.mkdir(parents=True, exist_ok=True)

REPO = "LTPhong/CSC15011_Detecting_AI-Generated_Code"

# Dataset has parquet files at root level
print("Downloading LTPhong train.parquet (~200MB, may take a few minutes)...")
local_path = hf_hub_download(
    repo_id=REPO,
    filename="train.parquet",
    repo_type="dataset",
    local_dir=str(RAW / "ltphong_cache"),
)

print(f"Downloaded to: {local_path}")

# Read and save as CSV for our pipeline
import pandas as pd

df = pd.read_parquet(local_path)
print(f"Total rows: {len(df)}")
print(f"Columns: {list(df.columns)}")
print(f"Label distribution:\n{df['label'].value_counts()}")

if "language" in df.columns:
    print(f"\nLanguage distribution:\n{df['language'].value_counts()}")

out = RAW / "ltphong_code.parquet"
df.to_parquet(out, index=False)
print(f"\n[OK] Saved to {out} ({out.stat().st_size / 1024 / 1024:.1f} MB)")
