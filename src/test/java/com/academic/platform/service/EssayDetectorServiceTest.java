package com.academic.platform.service;

import com.academic.platform.dto.DetectionResult;
import com.academic.platform.dto.DetectionSpan;
import com.academic.platform.ml.ModelResourceLoader;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Интеграционные тесты essay-детектора с реальной ONNX-моделью.
 * Если модели не выложены локально (classpath:models/) — тесты скипаются.
 *
 * Главный тест воспроизводит баг усечения: tokenizer.json содержит встроенный
 * truncation max_length=384, и без optTruncation(false) весь текст обрезался
 * до 384 токенов ДО чанкинга — длинные эссе анализировались только по началу.
 */
class EssayDetectorServiceTest {

    private static EssayDetectorService service;

    // ~190 токенов формального текста; повторяем, чтобы гарантированно превысить 384
    private static final String FORMAL_PARAGRAPH = """
            Social media has become an integral part of modern life, influencing communication, \
            relationships, and even mental health. While platforms like Instagram, Twitter, and TikTok \
            offer unprecedented opportunities for connection, they also raise serious concerns that cannot \
            be ignored. First and foremost, social media enables people to stay connected with friends and \
            family across great distances. A single post or message can reach hundreds of people instantly, \
            fostering a sense of community that was impossible before the digital age. Additionally, these \
            platforms provide valuable educational resources and professional networking opportunities. \
            However, excessive use of social media has been linked to increased rates of anxiety and \
            depression, particularly among teenagers. Studies show that constant comparison to curated \
            online personas can damage self-esteem. Moreover, the spread of misinformation on these \
            platforms poses a significant threat to informed public discourse.""";

    @BeforeAll
    static void setUp() {
        service = new EssayDetectorService(
                new ModelResourceLoader(new DefaultResourceLoader()),
                new com.academic.platform.config.DetectionPolicy(0.85, 0.75),
                "classpath:models/essay_model.onnx",
                "classpath:models/essay_tokenizer");
        service.init();
    }

    @Test
    void longEssayIsAnalyzedBeyondFirst384Tokens() {
        Assumptions.assumeTrue(service.isAvailable(), "ONNX model not present locally");

        String longText = (FORMAL_PARAGRAPH + "\n\n").repeat(12).strip(); // ~2300 токенов
        DetectionResult result = service.analyzeDetailed(longText);

        assertNotNull(result);
        List<DetectionSpan> spans = result.getSpans();
        assertNotNull(spans);
        // при truncation=384 чанков было бы максимум 2
        assertTrue(spans.size() >= 5,
                "Expected >=5 chunks for ~2300-token text, got " + spans.size()
                        + " — tokenizer truncation is back?");

        // спаны непрерывны, без перекрытий и покрывают весь текст
        assertEquals(0, spans.get(0).getStartChar());
        for (int i = 1; i < spans.size(); i++) {
            assertEquals(spans.get(i - 1).getEndChar(), spans.get(i).getStartChar(),
                    "spans must be contiguous at index " + i);
        }
        assertEquals(longText.length(), spans.get(spans.size() - 1).getEndChar());

        // конкатенация спанов восстанавливает исходный текст (подсветка не дублирует)
        StringBuilder sb = new StringBuilder();
        spans.forEach(s -> sb.append(s.getText()));
        assertEquals(longText, sb.toString());

        // формальный GPT-текст должен получать заметный AI-скор
        assertTrue(result.getAiWrittenPercent() >= 50,
                "formal AI text scored " + result.getAiWrittenPercent());
    }

    @Test
    void shortEssayProducesSingleFullCoverageSpan() {
        Assumptions.assumeTrue(service.isAvailable(), "ONNX model not present locally");

        DetectionResult result = service.analyzeDetailed(FORMAL_PARAGRAPH);
        assertNotNull(result);
        assertEquals(1, result.getSpans().size());
        assertEquals(0, result.getSpans().get(0).getStartChar());
        assertEquals(FORMAL_PARAGRAPH.length(), result.getSpans().get(0).getEndChar());
    }

    @Test
    void nonEnglishTextIsRejectedHonestly() {
        Assumptions.assumeTrue(service.isAvailable(), "ONNX model not present locally");

        String russian = """
                Социальные сети стали неотъемлемой частью современной жизни, влияя на общение, \
                отношения и даже психическое здоровье. Платформы дают беспрецедентные возможности \
                для связи, но одновременно вызывают серьёзные опасения, которые нельзя игнорировать.""";
        DetectionResult result = service.analyzeDetailed(russian);

        assertNotNull(result);
        assertNull(result.getAiWrittenPercent(), "non-English text must not get a score");
        assertTrue(result.getFeedback().contains("англоязычные"));
    }

    @Test
    void languageHeuristic() {
        assertTrue(EssayDetectorService.isMostlyEnglish(FORMAL_PARAGRAPH));
        assertFalse(EssayDetectorService.isMostlyEnglish(
                "Бұл мәтін толығымен қазақ тілінде жазылған және модель оны талдай алмайды, "
                        + "сондықтан жүйе шынайы жауап беруі керек."));
        // короткие строки не гейтим
        assertTrue(EssayDetectorService.isMostlyEnglish("Привет"));
    }
}
