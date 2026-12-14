package com.example.mealoptimizerservice.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("weekly")
public record WeeklySettings(Strategy strategy, int parallelism, int earlyMs, int normalMs,
                             int searchMs, int taskMs, int budgetMs) {
    public enum Strategy { SEQUENTIAL, PARALLEL, PARALLEL_EARLY_STOP }

    public WeeklySettings {
        if (strategy == null || parallelism < 1 || parallelism > 3
                || earlyMs <= 0 || earlyMs > normalMs || normalMs > searchMs
                || searchMs >= taskMs || budgetMs <= 0) {
            throw new IllegalArgumentException("Invalid weekly solver settings");
        }
    }
}
