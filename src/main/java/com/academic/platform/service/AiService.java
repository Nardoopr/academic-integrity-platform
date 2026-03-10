package com.academic.platform.service;

import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import okhttp3.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AiService {

    @Value("${openai.api.key}")
    private String apiKey;

    @Value("${openai.model}")
    private String model;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final OkHttpClient httpClient = new OkHttpClient();

    public void analyzeSubmission(Submission submission) throws Exception {
        String workType = submission.getAssignment().getType() == AssignmentType.ESSAY
                ? "эссе" : "код";

        String prompt = """
                Ты — система проверки академической честности.
                Проверь следующую студенческую работу (тип: %s).
                
                Задание: %s
                
                Работа студента:
                %s
                
                Выполни анализ и ответь СТРОГО в формате JSON (без лишнего текста):
                {
                  "score": <число от 0 до 100, оценка качества работы>,
                  "ai_written_percent": <число от 0 до 100, вероятность что написано ИИ>,
                  "is_human_written": <true или false>,
                  "feedback": "<краткий отзыв на русском языке, 2-3 предложения>"
                }
                """.formatted(
                workType,
                submission.getAssignment().getTitle(),
                submission.getContent()
        );

        String requestBody = objectMapper.writeValueAsString(
                new java.util.HashMap<>() {{
                    put("model", model);
                    put("messages", new Object[]{
                            new java.util.HashMap<>() {{
                                put("role", "user");
                                put("content", prompt);
                            }}
                    });
                    put("max_tokens", 500);
                    put("temperature", 0.3);
                }}
        );

        Request request = new Request.Builder()
                .url("https://api.openai.com/v1/chat/completions")
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .post(RequestBody.create(requestBody,
                        MediaType.parse("application/json")))
                .build();

        try (Response response = httpClient.newCall(request).execute()) {
            if (!response.isSuccessful()) {
                throw new RuntimeException("OpenAI API ошибка: " + response.code());
            }

            String responseBody = response.body().string();
            JsonNode root = objectMapper.readTree(responseBody);
            String content = root
                    .path("choices").get(0)
                    .path("message")
                    .path("content").asText();

            // Убираем markdown если есть
            content = content.replace("```json", "").replace("```", "").trim();

            JsonNode result = objectMapper.readTree(content);

            submission.setAiScore(result.path("score").asInt());
            submission.setAiWrittenPercent(result.path("ai_written_percent").asInt());
            submission.setAiFeedback(result.path("feedback").asText());

            System.out.println("=== AI ПРОВЕРКА ЗАВЕРШЕНА ===");
            System.out.println("Оценка: " + submission.getAiScore());
            System.out.println("AI написано: " + submission.getAiWrittenPercent() + "%");
        }
    }
}