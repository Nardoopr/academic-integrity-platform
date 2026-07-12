package com.academic.platform.ml;

import com.academic.platform.dto.DetectionSpan;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.List;

@Slf4j
@Component("spansHelper")
public class SpansHelper {

    private final ObjectMapper mapper = new ObjectMapper();
    private static final TypeReference<List<DetectionSpan>> TYPE = new TypeReference<>() {};

    public List<DetectionSpan> parse(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return mapper.readValue(json, TYPE);
        } catch (Exception e) {
            log.warn("Failed to parse spans JSON: {}", e.getMessage());
            return Collections.emptyList();
        }
    }

    public String zone(double pAi) {
        // Синхронизировано с FeedbackMessages: danger только с калиброванного порога 0.85
        if (pAi >= 0.85) return "danger";
        if (pAi >= 0.40) return "warning";
        return "success";
    }

    public int percent(double pAi) {
        return (int) Math.round(pAi * 100);
    }
}
