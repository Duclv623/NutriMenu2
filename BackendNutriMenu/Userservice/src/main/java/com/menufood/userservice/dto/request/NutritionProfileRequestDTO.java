package com.menufood.userservice.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.menufood.userservice.entity.WeightPace;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;

@Getter
@Setter
@JsonIgnoreProperties({"name", "age", "weightEnergy", "mealProfileIssue"})
public class NutritionProfileRequestDTO {
    private LocalDate dateOfBirth;
    private String gender;
    private BigDecimal height;
    private BigDecimal weight;
    private BigDecimal targetWeight;
    private String activityLevel;
    private String goal;
    private WeightPace weightPace;
    private Set<String> allergies = new LinkedHashSet<>();
    private Set<String> excludedFoods = new LinkedHashSet<>();
    private String preferences;
    private boolean confirmed;
    private boolean pregnant;
    private boolean specialDiet;

    private boolean stableType2Only;
    private Long version;
}
