package com.menufood.userservice.dto.response;

import com.menufood.userservice.entity.ActivityLevel;
import com.menufood.userservice.entity.Gender;
import com.menufood.userservice.entity.WeightGoal;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.entity.EnergyFormula;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import tools.jackson.databind.annotation.JsonDeserialize;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor(access = AccessLevel.PRIVATE)
public class UserProfileResponseDTO {
    private UUID userId;
    private LocalDate dateOfBirth;
    private int age;
    private Gender gender;
    private BigDecimal height;
    private BigDecimal weight;
    private ActivityLevel activityLevel;
    private WeightGoal goal;
    private WeightPace weightPace;
    private EnergyFormula energyFormula;
    private Boolean unintentionalWeightLoss;
    private boolean gainReviewConfirmed;
    private LocalDate energyReviewStartedOn;
    private BigDecimal targetWeight;
    private boolean confirmed;
    private boolean pregnant;
    private boolean specialDiet;
    private boolean stableType2Only;
    private Long version;
    @JsonDeserialize(as = LinkedHashSet.class)
    private Set<String> allergies;
    @JsonDeserialize(as = LinkedHashSet.class)
    private Set<String> restrictedIngredients;
    @JsonDeserialize(as = LinkedHashSet.class)
    private Set<String> preferences;
    private Instant updatedAt;
}
