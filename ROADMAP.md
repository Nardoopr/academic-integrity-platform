# Roadmap

Where the Academic Integrity Platform is, and where it's going. This is a living
document — items move between sections as priorities shift.

## Vision

A trustworthy, self-improving system for flagging AI-generated and plagiarised
student work. "Trustworthy" means calibrated confidence, transparent
explanations, and a human always in the loop. "Self-improving" means every
teacher decision makes the next prediction better.

## Where we are today (honest snapshot)

| Area | State | Measured |
|------|-------|----------|
| Essay AI-detection | Works (DistilBERT, chunk-and-aggregate, span highlights) | F1 ≈ 0.973 on held-out test; ≈ 0.93 on adversarial/paraphrased holdout |
| Code AI-detection | Baseline only (TF-IDF + LogReg, Python-only) | F1 ≈ 0.87 |
| Plagiarism | **Not implemented** (planned) | — |
| Continuous learning | **None** — teacher verdicts are discarded | — |
| Threshold calibration | Hardcoded 20/40/60/80 %, not data-driven | — |
| Engineering maturity | 1 smoke test, no Docker, no model registry, no prod metrics | — |
| Language coverage | Essays: English only. Code: Python only | — |

The two things that most limit us right now: **(1)** the model never improves
after deployment, and **(2)** decision thresholds are guesses, not calibrated to
a real false-positive budget. Everything below is ordered to fix those first.

---

## Guiding principle: the data flywheel

The single highest-leverage investment. Every submission already passes a teacher
who implicitly labels it (accept the AI verdict / override it / escalate to an
oral defense with an outcome). Today that signal is thrown away. Capturing it
turns every teacher into a labeller and makes accuracy a function of usage:

```
submission → model prediction → teacher decision (label) → labeled store
     ^                                                          |
     |                                                          v
  better model  <──  periodic retrain + holdout eval  <──  active-learning queue
                     (champion/challenger promotion)     (surface uncertain cases first)
```

This loop is the backbone of the "Now" and "Next" sections.

## Guiding principle 2: provenance over detection

Industry consensus as of 2026: content-only AI detectors are not reliable enough
to be proof. OpenAI retired its own text classifier and now frames detector
output as "a starting point for a conversation, not a conclusion," with **process
evidence** (drafts, paste vs typing, revision history) mattering most; Turnitin's
own false-positive rate climbs to ~1–20% on mixed/short work. So the durable moat
is not a better detector alone — it's capturing *how* the work was produced.

The detector becomes **one signal** in a provenance-first system:

- **Process telemetry** — instrument the submission editor to record paste events,
  typing bursts, pauses, total active time, and revision count. (This is exactly
  what Grammarly Authorship and ClassGuard productise; a large 2025–2026 research
  line shows keystroke dynamics reliably flag transcribed *and* paraphrased AI text.)
- **Per-student stylometric fingerprint** — compare each new submission to the same
  student's past *teacher-verified* work; divergence is a flag. Feeds directly off
  the flywheel's accumulating per-student labels.
- **Process-based code** — after a code submission, ask the student to explain what
  each part does; an LLM checks the explanation against the code for consistency.
  Oral/explain follow-ups are cited as the single most effective anti-AI measure.
- **Watermark/provenance check** — detect SynthID-Text / C2PA signals when present
  (near-certain when found; not yet universal). Forward-looking, low-effort hook.

---

## Now (current focus)

**1. Capture teacher feedback as labels.**
- New `feedback` fields on `Submission`: `teacherVerdict` (AI / HUMAN / MIXED / UNSURE),
  `verdictConfidence`, `oralDefenseOutcome`, `decidedAt`, plus the model's
  prediction snapshot (`predictedAiPercent`, `modelVersion`).
- Teacher UI: one-click "agree / disagree" on each AI verdict; capture the
  override reason.
- Nothing leaves the JVM — labels live in PostgreSQL.

**2. Calibrate thresholds on real data, not vibes.**
- ✅ Harness shipped: `ml/eval/correctness_eval.py` consumes the exported
  `labeled-data.csv`, re-scores with the production inference, sweeps thresholds,
  and recommends the operating point that maximizes recall while keeping the
  false-positive rate (wrongful accusations) within a budget. Decision logic
  unit-checked.
- ✅ Wired into the app: single `DetectionPolicy` (config `ml.decision-threshold`,
  default 0.80 = prior behavior) drives the accusation tier in `FeedbackMessages`
  and the decision point in `ModelQualityService`. Set the value
  `correctness_eval.py` recommends and the whole app moves together — no code
  change. Covered by `FeedbackMessagesTest` (threshold controls the
  "call for oral defense" boundary).

**3. Honesty & maturity pass.**
- README now matches reality (done: removed phantom plagiarism, fixed Java
  version). Next: real test coverage beyond the smoke test (MockMvc for
  controllers, unit tests for the aggregation/feedback logic).
- Dockerfile + docker-compose (app + PostgreSQL) for one-command run.
- Model versioning: stamp each `.onnx` with a version + metrics manifest so
  predictions are traceable to the model that made them.

**4. Fix the tokenizer truncation.** ✅ shipped
- `tokenizer.json` truncated input to 384 tokens *before* chunking, so long
  essays were only partially seen → wrong verdicts on long work. Disabled
  built-in truncation (`optTruncation(false)`) so chunk-and-aggregate sees the
  whole document; capped chunks for bounded latency; aggregation extracted and
  unit-tested (`EssayDetectorAggregationTest`).
- ⚠ Needs runtime re-check on the real model (not present in CI): confirm long
  human essays don't gain false positives via the 0.4·max term now that more
  chunks are analyzed — this is exactly what the eval harness below must measure.

## Next (after the loop closes)

**4b. Model-quality view + labeled-data export.** ✅ shipped (first cut)
- Admin "Качество модели" page measures detector-vs-teacher agreement on real
  labels (confusion matrix, accuracy/precision/recall on production data) and
  exports the accumulated labels as CSV (`/admin/labeled-data.csv`) to feed
  retraining — the first concrete turn of the flywheel. Metric math covered by
  unit tests (`ModelQualityServiceTest`). Next: wire the CSV into a retrain job (#5).

**5. Retraining pipeline.**
- ✅ Champion/challenger shipped: `ml/train/retrain.py` folds the exported
  teacher labels into the training set, retrains via the existing pipeline,
  evaluates champion vs challenger on the frozen holdout, and **promotes only if
  the new model doesn't raise false accusations (FPR) or regress recall** — else
  it restores the champion. Gate logic unit-checked; dry-run by default,
  `--promote` to swap. `ml/eval/benchmark.py` gives the large-scale view.
- Next: schedule it; add per-source-slice gating and drift monitoring (track the
  teacher-override rate over time; alert when new LLMs degrade the detector).

**6. Active learning.**
- Surface low-confidence submissions (p ≈ 0.4–0.6) to teachers first — these are
  the highest-information labels and close the accuracy gap fastest.

**7. Robustness to evasion.**
- Add humanized-AI samples (Ghostbuster-style) to fight the "humanized GPT slips
  through" failure.
- Add narrative/creative human writing to fight false positives on genuine
  expressive essays.
- Perplexity / LM-score ensemble as a second, independent signal (deferred from
  the essay-v3 design until single-classifier robustness is proven).

**8. Upgrade the code detector.**
- TF-IDF + LogReg is a baseline. Move to a code-aware model (CodeBERT /
  GraphCodeBERT) and stop flagging clean competitive-programming code as AI.

**9. Process telemetry on the submission editor.** ✅ shipped (first cut)
- Records paste events + pasted chars (and largest single paste), typed chars,
  corrections, and active editing time on the submission form; stored on
  `Submission` and shown to the teacher as a "process evidence" block (e.g.
  "Вставлено 99% текста") next to the ML score. Advisory only, never a verdict.
- Next: per-student baseline, drag-drop/IME edge cases, and feeding these
  signals into the combined risk view alongside the detector + teacher verdict.

**10. File ingestion (PDF / DOCX / ODT / TXT).** ✅ shipped (first cut)
- Apache Tika extracts text from uploads and feeds the existing detectors; the
  student form takes a file as an alternative to typing. For Office/PDF formats
  it mines metadata as provenance — author, producing application, edit time,
  revision count — shown to the teacher in a "Файл и метаданные" block.
- Next: surface revision-history / track-changes detail where present, and
  combine the doc-metadata flags into the unified risk view.

**11. Process-based code "explain your solution".**
- After a code submission, prompt the student to explain key fragments; an LLM
  checks the explanation for consistency with the code. Ties into the existing
  "call the student for an oral defense" recommendation — and can auto-generate
  the viva questions.

**12. Unified risk view.** ✅ shipped (first cut)
- `RiskAssessor` folds every signal — detector score, paste ratio, time-on-task,
  document metadata — into one transparent 0–100 risk score + level, with a
  factor list explaining *why*. Shown as a header badge and a "Сводка риска"
  block. Rule-based and explainable on purpose (evidence, not a black-box verdict);
  weights tuned so paste alone can't fabricate "high risk" without model support.
- Next: calibrate the weights/score against the accumulating teacher verdicts
  (close the loop with the flywheel), and make the list sortable by risk.

## Later (productisation & scale)

**9. Plagiarism check (the feature we just removed from the README).**
- Cross-submission similarity: token shingles + Jaccard for copy-paste, then
  embedding similarity for paraphrased reuse. Flag pairs, not just single docs.

**10. Coverage expansion.**
- Multilingual essays (Russian / Kazakh) via XLM-R — currently English-only.
- More code languages (Java, C++) beyond Python.

**11. Platform / startup hardening.**
- Async, queue-based inference so submission latency is decoupled from model time.
- REST API + LMS integration (Moodle / Canvas) so it's not just a standalone app.
- Multi-tenant org model, audit log, appeals workflow for contested flags.
- Quantize essay ONNX to int8 (~268 MB → ~65 MB) for cheaper deployment.

---

## Known limitations (tracked, not hidden)

- The model detects **style, not authorship** — heavily edited AI or unusually
  formal human writing can be misclassified. Mitigated by human-in-the-loop and
  calibrated thresholds, never by auto-penalising.
- A score is **evidence for a teacher**, not a verdict. The product must never
  present a flag as proof.
- Detection of AI text is an adversarial, moving target; sustained accuracy
  depends on the retraining loop above, not on any single trained model.
