package com.academic.platform.service;

import com.academic.platform.ml.ModelResourceLoader;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Канал авторства: стилометрическое сравнение новой работы с ПРОШЛЫМИ работами
 * того же студента (Burrows' Delta по частотам функциональных слов).
 *
 * Это принципиальный ответ на кейс «способный студент пишет гладко и
 * формально»: его baseline — его собственные работы, а не «человек вообще».
 * Канал строго advisory: низкая согласованность — повод присмотреться,
 * а не обвинение (стиль меняется со временем, темы различаются).
 *
 * Математика 1:1 с ml/train/calibrate_authorship.py (паритет закреплён тестом).
 */
@Slf4j
@Service
public class AuthorshipService {

    /** Минимум пригодных прошлых работ; меньше — канал молчит. */
    public static final int MIN_PRIORS = 2;

    private final ModelResourceLoader loader;
    private final String calibrationPath;

    private String[] words;
    private Map<String, Integer> wordIndex;
    private double[] mu;
    private double[] sigma;
    private double w0;
    private double wDelta;
    private int minTokens;
    private boolean available = false;

    // Python re.\w — юникодный; совпадение токенизации критично для паритета
    private static final Pattern WORD = Pattern.compile("\\b\\w+\\b", Pattern.UNICODE_CHARACTER_CLASS);

    public AuthorshipService(
            ModelResourceLoader loader,
            @Value("${ml.authorship.calibration-path:classpath:models/authorship_calibration.json}") String calibrationPath) {
        this.loader = loader;
        this.calibrationPath = calibrationPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] bytes = loader.loadBytesOrNull(calibrationPath);
            if (bytes == null) {
                log.warn("Authorship calibration not found ({}) - channel disabled", calibrationPath);
                return;
            }
            JsonNode root = new ObjectMapper().readTree(bytes);
            JsonNode wordsNode = root.get("function_words");
            this.words = new String[wordsNode.size()];
            this.wordIndex = new HashMap<>();
            for (int i = 0; i < wordsNode.size(); i++) {
                words[i] = wordsNode.get(i).asText();
                wordIndex.put(words[i], i);
            }
            this.mu = toArray(root.get("mu"));
            this.sigma = toArray(root.get("sigma"));
            this.w0 = root.get("same_author").get("w0").asDouble();
            this.wDelta = root.get("same_author").get("w_delta").asDouble();
            this.minTokens = root.get("min_tokens").asInt();
            this.available = true;
            log.info("AuthorshipService ready: {} function words, minTokens={}", words.length, minTokens);
        } catch (Exception e) {
            log.error("AuthorshipService init failed: {}", e.getMessage());
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    /**
     * Сравнивает новую работу с прошлыми. null — если канал недоступен,
     * текст слишком короткий или пригодной истории меньше {@link #MIN_PRIORS}.
     */
    public AuthorshipResult assess(String newText, List<String> priorTexts) {
        if (!available || newText == null || priorTexts == null) {
            return null;
        }
        double[] zNew = zVector(newText);
        if (zNew == null) {
            return null;
        }
        List<double[]> zPriors = new ArrayList<>();
        for (String prior : priorTexts) {
            double[] z = prior == null ? null : zVector(prior);
            if (z != null) {
                zPriors.add(z);
            }
        }
        if (zPriors.size() < MIN_PRIORS) {
            return null;
        }
        double[] deltas = new double[zPriors.size()];
        for (int i = 0; i < zPriors.size(); i++) {
            deltas[i] = delta(zNew, zPriors.get(i));
        }
        double median = median(deltas);
        double pSame = 1.0 / (1.0 + Math.exp(-(w0 + wDelta * median)));
        return new AuthorshipResult(median, pSame, zPriors.size());
    }

    /** z-вектор частот функциональных слов; null если текст короче minTokens. */
    double[] zVector(String text) {
        Matcher m = WORD.matcher(text.toLowerCase());
        int total = 0;
        int[] counts = new int[words.length];
        while (m.find()) {
            total++;
            Integer idx = wordIndex.get(m.group());
            if (idx != null) {
                counts[idx]++;
            }
        }
        if (total < minTokens) {
            return null;
        }
        double[] z = new double[words.length];
        for (int i = 0; i < words.length; i++) {
            z[i] = ((double) counts[i] / total - mu[i]) / sigma[i];
        }
        return z;
    }

    static double delta(double[] a, double[] b) {
        double sum = 0;
        for (int i = 0; i < a.length; i++) {
            sum += Math.abs(a[i] - b[i]);
        }
        return sum / a.length;
    }

    static double median(double[] values) {
        double[] sorted = values.clone();
        Arrays.sort(sorted);
        int n = sorted.length;
        return n % 2 == 1 ? sorted[n / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2.0;
    }

    private static double[] toArray(JsonNode node) {
        double[] arr = new double[node.size()];
        for (int i = 0; i < node.size(); i++) {
            arr[i] = node.get(i).asDouble();
        }
        return arr;
    }

    /**
     * @param medianDelta  медианная Burrows' Delta до прошлых работ
     * @param pSameAuthor  калиброванная P(тот же автор), 0..1
     * @param priorCount   сколько прошлых работ реально использовано
     */
    public record AuthorshipResult(double medianDelta, double pSameAuthor, int priorCount) {}
}
