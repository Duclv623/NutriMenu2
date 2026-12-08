package com.example.mealoptimizerservice.dto.response;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SolverMetricsSummaryResponse {
    private long totalRuns;
    private long optimalCount;
    private long feasibleCount;
    private long infeasibleCount;
    private double successRatePct;
    private double avgSolveTimeMs;
    private int activeSolverThreads;
    private int queuedSolverTasks;
}
