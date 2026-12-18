package com.example.mealoptimizerservice.entity;

import jakarta.persistence.*;
import lombok.*;

// --- FILE: SolverWeightProfile.java ---
@Entity
@Table(name = "solver_weight_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder(toBuilder = true)
public class SolverWeightProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 80)
    private String code;

    @Column(name = "name_vi", nullable = false, length = 150)
    private String nameVi;

    @Builder.Default
    @Column(name = "weight_carb_deviation", nullable = false)
    private Long weightCarbDeviation = 180L; // w1: Ưu tiên số 1 - Kiểm soát đường huyết

    @Builder.Default
    @Column(name = "weight_glycemic_load", nullable = false)
    private Long weightGlycemicLoad = 35L;  // w2: Giảm tổng GL

    @Builder.Default
    @Column(name = "weight_calorie_deviation", nullable = false)
    private Long weightCalorieDeviation = 30L; // w3: Cân bằng năng lượng TDEE

    @Builder.Default
    @Column(name = "weight_protein_fat_deviation", nullable = false)
    private Long weightProteinFatDeviation = 45L; // w4: Cân bằng Đạm & Béo

    @Builder.Default
    @Column(name = "weight_fiber_bonus", nullable = false)
    private Long weightFiberBonus = 30L; // w5: Thưởng chất xơ làm chậm hấp thu đường

    @Builder.Default
    @Column(name = "weight_preference_bonus", nullable = false)
    private Long weightPreferenceBonus = 50L; // w6: Thưởng sở thích người dùng

    @Builder.Default
    @Column(name = "max_time_seconds", nullable = false)
    private Double maxTimeSeconds = 1.5;

    @Builder.Default
    @Column(name = "num_search_workers", nullable = false)
    private Integer numSearchWorkers = 2;

    @Builder.Default
    @Column(name = "is_default", nullable = false)
    private Boolean isDefault = false;
}
