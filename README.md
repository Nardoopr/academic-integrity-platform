# Academic Integrity Platform

**Self-hosted AI-text detection for education — three independent detection channels, one calibrated ensemble, and process evidence instead of blind verdicts. All ML inference runs inside the Spring Boot JVM via ONNX Runtime. No student data ever leaves your server.**

![Java 17](https://img.shields.io/badge/Java-17-orange)
![Spring Boot 4](https://img.shields.io/badge/Spring%20Boot-4.0-brightgreen)
![ONNX Runtime](https://img.shields.io/badge/ONNX%20Runtime-1.18-blue)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)
![Tests](https://img.shields.io/badge/tests-35%20passing-brightgreen)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow)

<p align="center">
  <img src="docs/assets/three-channels.png" alt="Three detection channels overview" width="640">
</p>

## The problem

Teachers can't tell anymore whether an essay was written by a student or by ChatGPT — and every existing detector has the same fatal flaw: **it falsely accuses real people**. A single detector that is "97% accurate" still flags honest students who simply write polished, formal prose. OpenAI retired its own AI-text classifier for exactly this reason.

This platform takes a different stance: **detection is a signal, not a verdict**. Multiple independent signals are combined, calibrated against a false-positive budget, and presented to the teacher together with process evidence — the final call is always human.

## Three detection channels

| # | Channel | How it works | Why it's independent |
|---|---------|--------------|---------------------|
| 1 | **Style** | DistilBERT v4, fine-tuned on 51k texts including real adversarial attacks from the RAID benchmark (paraphrase, synonym swap, edit attacks) | Learns stylistic fingerprints of LLM prose |
| 2 | **Token statistics** | GPT-2 (int8 ONNX, 125 MB) computes Fast-DetectGPT discrepancy + perplexity — how "too predictable" each token is for a language model | Zero-shot: nothing trained, nothing to overfit |
| 3 | **Authorship** | Burrows' Delta stylometry compares the essay against the student's **own previous submissions** | A capable writer's baseline is themselves, not "humans in general" |

A calibrated logistic ensemble combines channels 1–2 (channel 3 is advisory); the accusation threshold is configurable (`ml.decision-threshold.*`) and tuned so confident verdicts stay near a 1% false-positive rate on the held-out test set. Everything below the threshold is explicitly labeled "needs human review".

**v3 → v4 on the adversarial holdout** (attacked AI + narrative human writing):

- Humanized-AI caught: **84.7% → 97.8%**
- False alarms on creative human writing: **36.4% → 20.2%**
- ROC-AUC: **0.832 → 0.977**

Ensemble on the clean test set: Precision 0.950, F1 0.967. Full metrics with per-source breakdowns ship in `src/main/resources/models/essay_ensemble.json` and `ml/eval/`.

## Beyond detection: process evidence

Because no detector is proof, the platform also captures **provenance** — evidence about *how* the work was produced:

- **Writing telemetry** — paste vs. typed characters, largest single paste, corrections, active editing time (captured in the submission form)
- **Document forensics** — author, creating application, total editing time and revision count extracted from uploaded PDF/DOCX via Apache Tika
- **Unified risk view** — one transparent, rule-based 0–100 score folding detector output, paste ratio and time-on-task into an explainable factor list for the teacher

## Data flywheel

Teacher verdicts close the loop: every reviewed submission becomes a labeled example.

```
teacher verdict → model-quality dashboard (detector-vs-teacher confusion matrix)
              → labeled-data CSV export
              → champion/challenger retraining (ml/train/retrain.py)
              → new model promoted ONLY if false positives don't rise
```

## Architecture

```
+--------------+     +------------------+     +--------------------+
|  Thymeleaf   | --> |   Spring Boot 4  | --> |    PostgreSQL      |
|  frontend    |     |   MVC + services |     | users/subs/labels  |
+--------------+     +--------+---------+     +--------------------+
                              |
                              v
                +---------------------------+
                |    ONNX Runtime (in-JVM)  |
                |  essay_v4  DistilBERT     |--+
                |  gpt2_lm   Fast-DetectGPT |--+--> calibrated ensemble
                |  authorship Burrows Delta |--+    (essay_ensemble.json)
                |  code_v1   TF-IDF+LogReg  |
                +---------------------------+
```

No Python in the request path — models are trained in Python, exported to ONNX, and served natively in Java. Java inference is pinned to the Python training pipeline by parity tests.

## Quick start

**Docker (recommended):**

```bash
# models must be present in src/main/resources/models/ (see ml/README.md)
DB_PASSWORD=yourpassword docker compose up -d --build
```

**Manual:** Java 17, Maven, PostgreSQL 14+.

```bash
# create DB "academic_db", then:
DB_USERNAME=postgres DB_PASSWORD=yourpassword ./mvnw spring-boot:run
```

App starts at `http://localhost:8080`; demo accounts (admin / teacher / student) are seeded on first run — see `DataInitializer`. Without ONNX models the app runs with detection gracefully disabled.

Training pipelines (datasets, fine-tuning, ONNX export, ensemble calibration, benchmarks) are documented in [ml/README.md](ml/README.md).

## Honest limitations

- Essays: **English only** (non-English submissions get an honest "unsupported language", not a fake score). Multilingual model is the top roadmap item.
- Code detection: Python only, classical-ML baseline — weak against variable renaming; treat as a soft signal.
- AI-text detection is fundamentally probabilistic. This platform is built so that **no student is ever accused by a score alone.**

## Project layout

```
src/main/java/com/academic/platform/
  config/       Security, DetectionPolicy (calibrated thresholds)
  controller/   student / teacher / admin MVC
  service/      detection channels, ensemble, authorship, provenance, risk
  ml/           feedback wording, calibration loaders, span helpers
ml/             Python: datasets, training, ONNX export, calibration, eval
docs/           design docs and ADRs
ROADMAP.md      now / next / later
```

## License

MIT — see [LICENSE](LICENSE).
