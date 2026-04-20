# 🔗 ONNX Runtime интеграциясы

[[ML-Overview|← ML шолу]]

## ONNX деген не?

**Open Neural Network Exchange** — нейросеткаларды сақтаудың ашық стандарты.
- PyTorch, TensorFlow, sklearn → ONNX
- ONNX → кез келген тілде (Java, C#, Python, JavaScript, Rust)

## Архитектура

```
Python (тек offline)              Java (runtime)
┌─────────────────┐               ┌──────────────────┐
│ train_*.py      │               │ Spring Boot App  │
│  ↓ оқыту        │               │  ↓               │
│ PyTorch/sklearn │               │ EssayDetector    │
│  ↓ экспорт      │               │  ↓ load .onnx    │
│ essay.onnx      │───────────────→│ OrtSession       │
│ code.onnx       │   copy files  │  ↓ .run()        │
└─────────────────┘               │ DetectionResult  │
                                  └──────────────────┘
```

## Неліктен ONNX, Python-сервер емес?

| Себеп | ONNX | Python REST |
|-------|------|-------------|
| Процесс саны | 1 | 2 |
| Latency | Low (in-process) | +50–200мс (HTTP) |
| Deployment | 1 `.jar` | Docker-compose |
| Crash exposure | Low | High |
| Resource | аз | RAM × 2 |

## Java тәуелділіктер (`pom.xml`)

```xml
<dependency>
    <groupId>com.microsoft.onnxruntime</groupId>
    <artifactId>onnxruntime</artifactId>
    <version>1.18.0</version>
</dependency>
<dependency>
    <groupId>ai.djl.huggingface</groupId>
    <artifactId>tokenizers</artifactId>
    <version>0.28.0</version>
</dependency>
```

## Инициализация (@PostConstruct)

```java
env = OrtEnvironment.getEnvironment();
OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
opts.setIntraOpNumThreads(4);
session = env.createSession(modelBytes, opts);
tokenizer = HuggingFaceTokenizer.newInstance(tokenizerPath);
```

## Inference flow

### Эссе:
```
text → tokenizer.encode() → long[] ids, long[] mask
     → OnnxTensor.createTensor(env, {{ids}}, {{mask}})
     → session.run({"input_ids": t1, "attention_mask": t2})
     → logits[2]
     → softmax → [P(human), P(ai)]
     → DetectionResult(aiScore, feedback)
```

### Код:
```
source code → OnnxTensor.createTensor(env, {{"код"}})
            → session.run({"input": t})
            → probabilities[2]
            → DetectionResult
```

## Артықшылықтар

✅ Бір процесс — Python сервер керек емес
✅ Жылдам — ~450 мс эссе, ~200 мс код
✅ Портативті — `.jar` ішінде барлық модель
✅ Кросс-платформа — Windows/Linux/macOS
✅ Өндіріс-деңгей — Microsoft-тың ресми runtime

## Файлдар

- ☕ `src/main/java/.../service/EssayDetectorService.java`
- ☕ `src/main/java/.../service/CodeDetectorService.java`
- ☕ `src/main/java/.../service/SubmissionAnalysisService.java` (facade)
- ☕ `src/main/java/.../ml/ModelResourceLoader.java`

#ml #onnx #integration
