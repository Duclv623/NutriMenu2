package com.example.mealoptimizerservice.dto;

import com.example.mealoptimizerservice.entity.enums.*;
import lombok.*;
import java.math.BigDecimal;

// --- DTO Phản hồi Thực đơn & Giải trình Toán học CP-SAT ---
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MathematicalBreakdownDto {
    private SolverRunStatus solverStatus;
    private long solveTimeMs;
    private double objectiveValue;
    private int totalCandidatesEvaluated;
    private int totalDecisionVariables;
    private BigDecimal calOverKcal;
    private BigDecimal calUnderKcal;
    private BigDecimal carbOverG;
    private BigDecimal carbUnderG;
    private BigDecimal proteinOverG;
    private BigDecimal proteinUnderG;
    private BigDecimal fatOverG;
    private BigDecimal fatUnderG;
    private BigDecimal fiberUnderG;
}
