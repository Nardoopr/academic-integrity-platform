package com.academic.platform.service;

import ai.djl.huggingface.tokenizers.Encoding;
import ai.djl.huggingface.tokenizers.HuggingFaceTokenizer;
import ai.djl.huggingface.tokenizers.jni.CharSpan;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.DetectionResult;
import com.academic.platform.dto.DetectionSpan;
import com.academic.platform.ml.FeedbackMessages;
import com.academic.platform.ml.ModelResourceLoader;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.LongBuffer;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
public class EssayDetectorService {

    private static final int WINDOW = 384;
    private static final int STRIDE = 320;
    private static final double TRIM_FRAC = 0.1;
    private static final double W_MEAN = 0.6;
    private static final double W_MAX = 0.4;
    // Предохранитель: контент ограничен 50k символов (~8k токенов ≈ 25 окон),
    // но кап на число окон гарантирует ограниченное время инференса.
    private static final int MAX_CHUNKS = 64;

    private final ModelResourceLoader loader;
    private final DetectionPolicy policy;
    private final String modelPath;
    private final String tokenizerPath;

    private OrtEnvironment env;
    private OrtSession session;
    private HuggingFaceTokenizer tokenizer;
    private HuggingFaceTokenizer tokenizerNoSpecials;
    private long clsId;
    private long sepId;
    private boolean available = false;

    public EssayDetectorService(
            ModelResourceLoader loader,
            DetectionPolicy policy,
            @Value("${ml.essay.model-path}") String modelPath,
            @Value("${ml.essay.tokenizer-path}") String tokenizerPath) {
        this.loader = loader;
        this.policy = policy;
        this.modelPath = modelPath;
        this.tokenizerPath = tokenizerPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] modelBytes = loader.loadBytesOrNull(modelPath);
            if (modelBytes == null) {
                log.warn("Essay model not found ({}) - essay detector disabled", modelPath);
                return;
            }
            Path tokenizerDir = loader.extractTokenizerDir(tokenizerPath, "essay-tokenizer-");
            if (tokenizerDir == null) {
                log.warn("Essay tokenizer not found ({}) - essay detector disabled", tokenizerPath);
                return;
            }

            this.env = OrtEnvironment.getEnvironment();
            this.session = env.createSession(modelBytes, new OrtSession.SessionOptions());
            // КРИТИЧНО для правильности: tokenizer.json несёт встроенный truncation
            // (max_length=384). Без отключения encode() обрезает текст до ~280 слов
            // ДО чанкинга, и длинные эссе оцениваются лишь по началу.
            this.tokenizer = HuggingFaceTokenizer.builder()
                    .optTokenizerPath(tokenizerDir)
                    .optTruncation(false)
                    .build();
            this.tokenizerNoSpecials = HuggingFaceTokenizer.builder()
                    .optTokenizerPath(tokenizerDir)
                    .optAddSpecialTokens(false)
                    .optTruncation(false)
                    .build();

            long[] specials = tokenizer.encode("").getIds();
            this.clsId = specials.length > 0 ? specials[0] : 101L;
            this.sepId = specials.length > 1 ? specials[specials.length - 1] : 102L;

            this.available = true;
            log.info("EssayDetectorService ready: {} (cls={}, sep={})", modelPath, clsId, sepId);
        } catch (Throwable t) {
            log.error("EssayDetectorService init failed: {}", t.getMessage(), t);
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    public DetectionResult analyze(String text) {
        return analyzeDetailed(text);
    }

    public DetectionResult analyzeDetailed(String text) {
        if (!available || text == null || text.isBlank()) {
            return null;
        }
        if (!isMostlyEnglish(text)) {
            return FeedbackMessages.unsupportedLanguage();
        }
        try {
            Encoding full = tokenizerNoSpecials.encode(text);
            long[] allIds = full.getIds();
            if (allIds.length == 0) {
                return null;
            }

            int[] tokenEndChars = tokenEndChars(full, text, allIds.length);
            List<ChunkResult> chunks = new ArrayList<>();

            int i = 0;
            while (i < allIds.length && chunks.size() < MAX_CHUNKS) {
                int end = Math.min(i + WINDOW - 2, allIds.length);
                int innerLen = end - i;
                long[] ids = new long[innerLen + 2];
                long[] attn = new long[innerLen + 2];
                ids[0] = clsId;
                System.arraycopy(allIds, i, ids, 1, innerLen);
                ids[innerLen + 1] = sepId;
                Arrays.fill(attn, 1L);

                double pAi = runOnce(ids, attn);
                chunks.add(new ChunkResult(i, end, pAi));

                if (end >= allIds.length) break;
                i += STRIDE;
            }

            double docScore = aggregate(chunks);
            DetectionResult base = FeedbackMessages.build(docScore, "essay", policy.decisionPercent("essay"));
            if (base == null) return null;

            // Окна перекрываются (stride < window), поэтому для подсветки строим
            // непрерывные неперекрывающиеся сегменты: скор чанка относим к его
            // «новой» части — от конца предыдущего сегмента до конца чанка.
            List<DetectionSpan> spans = new ArrayList<>(chunks.size());
            int prevEnd = 0;
            for (int k = 0; k < chunks.size(); k++) {
                ChunkResult c = chunks.get(k);
                int e = (k == chunks.size() - 1)
                        ? text.length()
                        : Math.min(text.length(), tokenEndChars[c.end - 1]);
                if (e <= prevEnd) continue;
                spans.add(DetectionSpan.builder()
                        .startChar(prevEnd)
                        .endChar(e)
                        .pAi(c.pAi)
                        .text(text.substring(prevEnd, e))
                        .build());
                prevEnd = e;
            }
            base.setSpans(spans);
            return base;
        } catch (Throwable t) {
            log.error("Essay inference error: {}", t.getMessage(), t);
            return null;
        }
    }

    /**
     * Char-offset конца каждого токена. Основной путь — реальные offsets из
     * токенизатора; fallback — линейная аппроксимация по средней длине токена.
     */
    private static int[] tokenEndChars(Encoding full, String text, int n) {
        int[] ends = new int[n];
        CharSpan[] charSpans = full.getCharTokenSpans();
        double charsPerToken = Math.max(1.0, (double) text.length() / n);
        int last = 0;
        for (int t = 0; t < n; t++) {
            int e;
            if (charSpans != null && t < charSpans.length && charSpans[t] != null) {
                e = charSpans[t].getEnd();
            } else {
                e = (int) Math.round((t + 1) * charsPerToken);
            }
            e = Math.max(last, Math.min(e, text.length()));
            ends[t] = e;
            last = e;
        }
        return ends;
    }

    /**
     * Модель обучена только на английском. Не-латинский текст (рус/каз и т.д.)
     * дал бы бессмысленный скор — честно сообщаем, что язык не поддерживается.
     */
    static boolean isMostlyEnglish(String text) {
        int letters = 0;
        int latin = 0;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (Character.isLetter(ch)) {
                letters++;
                if (ch <= 0x024F) latin++; // Basic Latin + Latin-1 + Extended
            }
        }
        if (letters < 40) return true; // слишком мало букв, чтобы судить
        return (double) latin / letters >= 0.7;
    }

    private double runOnce(long[] ids, long[] attn) throws OrtException {
        long[] shape = new long[]{1, ids.length};
        try (OnnxTensor idsT = OnnxTensor.createTensor(env, LongBuffer.wrap(ids), shape);
             OnnxTensor attnT = OnnxTensor.createTensor(env, LongBuffer.wrap(attn), shape)) {
            Map<String, OnnxTensor> inputs = new HashMap<>();
            inputs.put("input_ids", idsT);
            inputs.put("attention_mask", attnT);
            try (OrtSession.Result result = session.run(inputs)) {
                float[][] logits = (float[][]) result.get(0).getValue();
                return softmaxAiProbability(logits[0]);
            }
        }
    }

    private static double aggregate(List<ChunkResult> chunks) {
        if (chunks.isEmpty()) return 0.0;
        return aggregateScores(chunks.stream().mapToDouble(ChunkResult::pAi).toArray());
    }

    /**
     * Документный скор из per-chunk вероятностей ИИ:
     * {@code 0.6·усечённое_среднее(10%) + 0.4·макс}. Усечение гасит шум,
     * слагаемое max ловит частично-ИИ работы (один сильно-ИИ абзац виден).
     * Package-private — покрыто юнит-тестами.
     */
    static double aggregateScores(double[] pAiScores) {
        if (pAiScores == null || pAiScores.length == 0) return 0.0;
        double[] scores = pAiScores.clone();
        Arrays.sort(scores);
        int trim = (int) Math.floor(scores.length * TRIM_FRAC);
        double sum = 0;
        int cnt = 0;
        for (int k = trim; k < scores.length - trim; k++) {
            sum += scores[k];
            cnt++;
        }
        double mean = cnt > 0 ? sum / cnt : scores[scores.length / 2];
        double max = scores[scores.length - 1];
        return W_MEAN * mean + W_MAX * max;
    }

    private static double softmaxAiProbability(float[] logits) {
        float m = Math.max(logits[0], logits[1]);
        double e0 = Math.exp(logits[0] - m);
        double e1 = Math.exp(logits[1] - m);
        return e1 / (e0 + e1);
    }

    @PreDestroy
    public void close() {
        try {
            if (session != null) session.close();
            if (tokenizer != null) tokenizer.close();
            if (tokenizerNoSpecials != null) tokenizerNoSpecials.close();
        } catch (Exception ignored) {
        }
    }

    private record ChunkResult(int start, int end, double pAi) {}
}
