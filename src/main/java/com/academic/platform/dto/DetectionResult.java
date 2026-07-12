package com.academic.platform.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class DetectionResult {
    private Integer qualityScore;
    private Integer aiWrittenPercent;
    /** Некруглённая вероятность AI (0..1) — для ансамблирования каналов. */
    private Double rawAiProbability;
    private String feedback;
    private String aiIndicators;
    private String humanIndicators;
    private String recommendation;
    private List<DetectionSpan> spans;
}
