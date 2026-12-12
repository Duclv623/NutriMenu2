package com.menufood.userservice.service;

import com.menufood.userservice.dto.request.NutritionProfileRequestDTO;
import com.menufood.userservice.dto.response.UserProfileResponseDTO;
import com.menufood.userservice.dto.response.WeightEnergy;
import com.menufood.userservice.entity.WeightGoal;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.mapper.NutritionProfileMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.Period;
import java.util.Arrays;
import java.util.List;

@Service
@RequiredArgsConstructor
public class WeightPreviewService {
    private final NutritionProfileMapper mapper;

    public record Option(WeightPace pace, WeightEnergy energy, Double days) {}
    public record Preview(Double bmi, List<Option> options) {}

    public Preview preview(NutritionProfileRequestDTO input) {
        var p = mapper.toUserProfile(input);
        if (p.getHeight() == null || p.getWeight() == null) return new Preview(null, List.of());
        double height = p.getHeight().doubleValue(), weight = p.getWeight().doubleValue();
        if (!(height >= 80 && height <= 250 && weight >= 20 && weight <= 400)) return new Preview(null, List.of());
        double bmi = weight / Math.pow(height / 100, 2);
        int age = p.getDateOfBirth() == null ? 0 : Period.between(p.getDateOfBirth(), LocalDate.now()).getYears();
        boolean maintain = p.getGoal() == WeightGoal.MAINTAIN_WEIGHT;
        if (age < 18 || age > 120 || (!maintain && (p.getTargetWeight() == null ||
                p.getTargetWeight().doubleValue() < 20 || p.getTargetWeight().doubleValue() > 400)))
            return new Preview(bmi, List.of());
        double target = maintain ? weight : p.getTargetWeight().doubleValue();
        double remaining = p.getGoal() == WeightGoal.LOSE_WEIGHT ? weight - target : target - weight;
        var options = Arrays.stream(WeightPace.values()).map(pace -> {
            var draft = UserProfileResponseDTO.builder().age(age).gender(p.getGender()).activityLevel(p.getActivityLevel())
                    .goal(p.getGoal()).pregnant(p.isPregnant()).specialDiet(p.isSpecialDiet()).weightPace(pace)
                    .weight(p.getWeight()).height(p.getHeight()).targetWeight(p.getTargetWeight()).build();
            var energy = WeightEnergy.preview(draft);
            Double days = null;
            if (energy != null && !maintain) {
                long gap = Math.abs(energy.targetKcal() - energy.maintenanceKcal());
                if (remaining <= 0) days = 0.0;
                else if (gap > 0) days = remaining * 7700 / gap;
            }
            return new Option(pace, energy, days);
        }).toList();
        return new Preview(bmi, options);
    }
}
