package com.academic.platform.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
@AllArgsConstructor
public class DetectionSpan {
    private int startChar;
    private int endChar;
    private double pAi;
    private String text;
}
