# Academic Integrity Platform

A Spring Boot platform for detecting AI-generated text and plagiarism in student submissions, built around fine-tuned BERT models served through ONNX Runtime.

Used for assignment review in higher education: students submit work, teachers see per-submission AI/plagiarism scores, span-level highlights showing exactly which sentences look AI-generated, and aggregated stats per group and per assignment.

## What it does

- **AI-text detection** for essays — fine-tuned DistilBERT classifier with chunk-and-aggregate inference for long documents and per-sentence span explanations.
- **AI-code detection** — TF-IDF + Logistic Regression baseline trained on human/AI code pairs.
- **Plagiarism check** — token-shingling similarity across the corpus of submissions.
- **Web app** — student submission flow, teacher review dashboard, admin CRUD for users / groups / assignments.

## Tech stack

- **Backend:** Java 21, Spring Boot 4, Spring Security, Spring Data JPA, PostgreSQL
- **ML inference:** ONNX Runtime (Java) — models exported from PyTorch
- **Training:** Python, PyTorch, HuggingFace Transformers (`DistilBertForSequenceClassification`), scikit-learn
- **Frontend:** Thymeleaf + vanilla JS (server-rendered)
- **Build:** Maven, npm (thesis tooling)

## Architecture

```
+--------------+    +----------------+    +-------------------+
|  Thymeleaf   |--->|  Spring Boot   |--->|   PostgreSQL      |
|   frontend   |    |   REST + MVC   |    | users/subs/grades |
+--------------+    +-------+--------+    +-------------------+
                            |
                            v
                  +---------------------+
                  |  ONNX Runtime (JVM) |
                  |  - essay-v3         |  <-- DistilBERT, seq 384
                  |  - code-v1          |  <-- TF-IDF + LogReg
                  |  - plagiarism       |  <-- shingle similarity
                  +---------------------+
```

## ML models

| Model | Task | Architecture | Notes |
|-------|------|--------------|-------|
| `essay_v3` | AI-text detection (essays) | DistilBERT base, seq len 384, 3 epochs | Trained on DAIGT v2 + RAID adversarial; chunk-and-aggregate for long inputs; sentence-level spans |
| `code_v1` | AI-code detection | TF-IDF + Logistic Regression | Lightweight baseline, runs on CPU |
| `plagiarism` | Cross-submission similarity | Token shingles + Jaccard | Detects copy-paste between students |

Training scripts and dataset builders live in `ml/`. Exported `.onnx` weights are not versioned — rebuild via `python ml/train/train_essay.py`.

## Getting started

**Prerequisites:** Java 21, Maven, PostgreSQL 14+, Python 3.10+ (only if you retrain models).

```bash
# 1. Configure the DB connection
cp src/main/resources/application.yml.example src/main/resources/application.yml
# edit DB url, username, password

# 2. Place ONNX models under src/main/resources/models/
#    (ask the maintainer or rebuild via ml/train/)

# 3. Run
./mvnw spring-boot:run
```

App starts on `http://localhost:8080`. Default seeded credentials are in `src/main/resources/data.sql`.

## Project layout

```
src/                     Spring Boot app (controllers, services, JPA entities)
  main/java/com/academic/platform/
    config/              Security, ML wiring
    controller/          MVC + REST
    model/               JPA entities
    repository/          Spring Data repos
    service/             Business logic + ML detector orchestration
ml/                      Python training pipeline
  train/                 Training scripts (essay v1/v2/v3, code)
  scripts/               Dataset builders (DAIGT, RAID)
  eval/                  Evaluation harness
  export/                ONNX exporters
docs/                    Design docs and ADRs
thesis/                  Thesis paper, defense materials
pom.xml                  Maven config
```

## Status

Used as a thesis project at university; in active development. Production-grade hardening (rate limiting, queue-based inference, model versioning) is on the roadmap.

## License

MIT — see [LICENSE](LICENSE).
