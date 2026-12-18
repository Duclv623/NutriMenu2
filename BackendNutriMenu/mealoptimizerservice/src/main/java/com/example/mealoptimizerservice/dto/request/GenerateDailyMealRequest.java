package com.example.mealoptimizerservice.dto.request;

import com.example.mealoptimizerservice.entity.enums.*;
import jakarta.validation.constraints.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

// --- DTO Yêu cầu Tạo Thực đơn (User & Dry-Run) ---
@Data
@NoArgsConstructor
@AllArgsConstructor(onConstructor_ = @com.fasterxml.jackson.annotation.JsonCreator(mode = com.fasterxml.jackson.annotation.JsonCreator.Mode.DISABLED))
@Builder(toBuilder = true)
public class GenerateDailyMealRequest {
    @NotNull
    private LocalDate planDate;

    @NotNull @DecimalMin("1000.0") @DecimalMax("3500.0")
    @Builder.Default
    private BigDecimal targetCaloriesKcal = new BigDecimal("1600.0");

    @NotNull @DecimalMin("80.0") @DecimalMax("500.0")
    @Builder.Default
    private BigDecimal targetNetCarbG = new BigDecimal("220.0"); // 55% của 1600 kcal

    @NotNull @DecimalMin("35.0") @DecimalMax("200.0")
    @Builder.Default
    private BigDecimal targetProteinG = new BigDecimal("70.0"); // 17.5% của 1600 kcal

    @NotNull @DecimalMin("20.0") @DecimalMax("175.0")
    @Builder.Default
    private BigDecimal targetFatG = new BigDecimal("48.9");     // 27.5% của 1600 kcal

    @Builder.Default
    @DecimalMin("0.0") @DecimalMax("55.0")
    private BigDecimal maxGiAllowed = new BigDecimal("55.0");   // Chọn thực phẩm GI <= 55

    @Builder.Default
    private BigDecimal maxDailyGl = new BigDecimal("80.0");     // Ràng buộc GL <= 80/ngày

    @Builder.Default
    private BigDecimal maxDailySodiumMg = BigDecimal.valueOf(2000);

    @Builder.Default
    private BigDecimal maxDailyCholesterolMg = new BigDecimal("300.0"); // < 300 mg/ngày

    @Builder.Default
    private BigDecimal minDailyFiberG = new BigDecimal("20.0"); // Thực đơn cá nhân ưu tiên 20–30 g chất xơ/ngày

    @Builder.Default
    private Set<MedicalTag> patientContraindications = new HashSet<>();

    /** Explicit exclusions resolved from the user's dish/ingredient preferences. */
    @NotNull @Size(max = 1000)
    @Builder.Default
    private Set<@Positive Long> excludedDishIds = new HashSet<>();

    @Builder.Default
    private String templateCode = "STANDARD_4_MEALS";

    @com.fasterxml.jackson.annotation.JsonIgnore
    private Long sourceProfileVersion;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Long includeDishId;

    @com.fasterxml.jackson.annotation.JsonIgnore
    private boolean generalReference;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private boolean teamRecipe;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private boolean combinedType2;

    private Long weightProfileId;

    @Builder.Default
    private boolean enableRandomPerturbation = true;
}
