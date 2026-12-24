<p align="center">
  <img src="docs/assets/banner.png" alt="Academic Integrity Platform: AI-text detection that gives teachers evidence, not verdicts" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Nardoopr/academic-integrity-platform/actions/workflows/ci.yml"><img src="https://github.com/Nardoopr/academic-integrity-platform/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Java-17-orange" alt="Java 17">
  <img src="https://img.shields.io/badge/Spring%20Boot-4.0-brightgreen" alt="Spring Boot 4.0">
  <img src="https://img.shields.io/badge/ONNX%20Runtime-1.18-blue" alt="ONNX Runtime 1.18">
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791" alt="PostgreSQL 16">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow" alt="MIT license"></a>
</p>

A web platform where students submit essays and code, and teachers see how likely the work is to be AI-generated, which passages look suspicious, and how the work was produced. It covers the whole path: datasets, model training, ONNX export, inference in Java, and the teacher's interface.

- **Private by design.** All models run inside the Spring Boot process. Student work never leaves your server.
- **Several signals.** An ensemble of a fine-tuned DistilBERT and GPT-2 token statistics, plus a comparison with the student's own past essays.
- **The teacher decides.** The score comes with highlighted passages, paste and typing data, and document metadata.

## Results

A single classifier flags too many honest writers. Adding token statistics cuts false positives by more than half, and recall drops by at most 2.5 points:

| Essay detection, threshold 0.5 | | DistilBERT alone | Ensemble |
|---|---|---:|---:|
| **Standard test** (500 texts) | False positives | 12.8% | **5.2%** |
| | Recall | 99.2% | 98.4% |
| | F1 | 0.936 | **0.967** |
| **Adversarial test** (400 texts) | False positives | 20.0% | **8.5%** |
| | Recall | 98.5% | 96.0% |
| | F1 | 0.902 | **0.939** |

The code detector (TF-IDF and logistic regression, Python only) reaches F1 0.872 on 6,000 samples.

These are internal test sets, not real coursework. The [model card](docs/MODEL_CARD.md) has the per-source results, known failures and the numbers at the production threshold.

## How it works

```mermaid
flowchart LR
    S[Student submits work] --> A[Spring Boot 4]
    A -->|essay| B[DistilBERT<br/>style]
    A -->|essay| G[GPT-2<br/>token statistics]
    A -->|essay| D[Burrows' Delta<br/>past essays]
    A -->|code| C[TF-IDF + LogReg]
    A --> P[Paste, typing and<br/>file metadata]
    B --> E[Calibrated ensemble]
    G --> E
    E --> V[Teacher's view]
    D -.->|advisory| V
    C --> V
    P --> V
    V --> L[(Verdict saved<br/>as a label)]
```

| Signal | Method |
|---|---|
| Style | DistilBERT fine-tuned on 51,200 texts, including paraphrase and synonym attacks from RAID |
| Token statistics | GPT-2 (int8) computes perplexity and the Fast-DetectGPT discrepancy |
| Authorship | Burrows' Delta against at least two of the student's previous essays |
| Process | Pasted and typed characters, corrections, active time, PDF and DOCX metadata |

### Engineering highlights

- **No Python at runtime.** Models are trained in Python, exported to ONNX and served from Java. Tests check that Java matches the Python reference.
- **Long essays are read in full.** Text is split into overlapping 384-token windows and the scores are combined, which also gives passage-level highlights.
- **It runs without the models.** If the ONNX files are missing, detection switches off and the rest of the platform keeps working.
- **Three roles.** Student, teacher and administrator, with Spring Security access rules.
- **Labels from teachers.** Verdicts feed a model-quality page and export to CSV.

## Screenshots

The interface is in Russian. These are from the April 2026 build.

| Teacher: assignments | Administrator: groups and users |
|---|---|
| <img src="docs/assets/screenshot-teacher.png" alt="Teacher dashboard with an assignment form and a list of assignments with average AI scores"> | <img src="docs/assets/screenshot-admin.png" alt="Administrator dashboard with user counts, groups and disciplines"> |

## Quick start

You need Docker and about 400 MB for the models.

```bash
git clone https://github.com/Nardoopr/academic-integrity-platform
cd academic-integrity-platform
./scripts/download-models.sh
DB_PASSWORD=choose-a-password docker compose up -d --build
```

Open `http://localhost:8080`. Demo accounts are created on first run and listed in [`DataInitializer`](src/main/java/com/academic/platform/config/DataInitializer.java). Their passwords are public, so change them before you expose the app to a network.

<details>
<summary>Run without Docker</summary>

You need Java 17 and PostgreSQL 14 or newer.

```bash
createdb -U postgres academic_db
DB_USERNAME=postgres DB_PASSWORD=your-password ./mvnw spring-boot:run
```

</details>

## Limitations

- **A score is not proof.** False positives happen, and formal human writing can score high. Never penalise a student on the score alone.
- **English essays only.** Other languages get an "unsupported language" message, not a score.
- **Code detection is a baseline.** It supports Python only and is a weak signal.
- **Retraining is not wired to the current model yet.** `retrain.py` still expects v3 labels and evaluates DistilBERT without the ensemble.
- **No plagiarism check.** The platform does not search for copied text.

## Project layout

```
src/main/java/    Spring Boot app: controllers, detectors, ensemble, risk summary
src/main/resources/  Thymeleaf templates, calibration files, ONNX models (downloaded)
ml/               datasets, training, ONNX export, calibration, evaluation
docs/             model card, design notes, project review
```

More: [model card](docs/MODEL_CARD.md) · [training guide](ml/README.md) · [roadmap](ROADMAP.md) · [project review, in Russian](docs/reviews/2026-09-18-project-assessment-ru.md)

## Author

Built by [Nartau Kaliakpar](https://github.com/Nardoopr) as a bachelor's thesis at L.N. Gumilyov Eurasian National University. Released under the [MIT license](LICENSE).
