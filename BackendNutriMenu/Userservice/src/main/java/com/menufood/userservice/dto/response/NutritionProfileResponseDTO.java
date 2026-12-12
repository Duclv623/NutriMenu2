package com.menufood.userservice.dto.response;

import java.math.BigDecimal;
import java.util.Set;
import com.menufood.userservice.entity.WeightPace;

public record NutritionProfileResponseDTO(
        String name, String dateOfBirth, int age, String gender,
        BigDecimal height, BigDecimal weight, BigDecimal targetWeight,
        String activityLevel, String goal, Set<String> allergies, Set<String> excludedFoods,
        String preferences, boolean confirmed, boolean pregnant, boolean specialDiet, boolean stableType2Only, long version,
        WeightPace weightPace, WeightEnergy weightEnergy) {
}
