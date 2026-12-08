package com.example.mealoptimizerservice.dto.response;

import lombok.*;
import java.util.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InfeasibilityDiagnosisResponse {
    private boolean isFeasibleUnderStandardRules;
    private List<String> detectedConflicts;
    private List<String> actionableRecommendations;
}
