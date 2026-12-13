package com.menufood.userservice.service;

import com.menufood.userservice.dto.request.NutritionProfileRequestDTO;
import com.menufood.userservice.dto.request.UserProfileRequestDTO;
import com.menufood.userservice.dto.response.UserProfileResponseDTO;
import com.menufood.userservice.dto.response.WeightEnergy;
import com.menufood.userservice.entity.WeightGoal;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.entity.EnergyFormula;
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

    public record Option(WeightPace pace, WeightEnergy energy, Double days, int nominalPercent,
                         long adjustmentKcal, int limitKcal, boolean capped, String unavailableReason) {}
    public record Preview(Double bmi, List<Option> options, List<Option> legacyOptions) {
        private Preview(Double bmi) {
            this(bmi, List.of(), List.of());
        }
    }

    public Preview preview(NutritionProfileRequestDTO input) {
        var p = mapper.toUserProfile(input);
        if (p.getHeight() == null || p.getWeight() == null) return new Preview(null);
        double height = p.getHeight().doubleValue(), weight = p.getWeight().doubleValue();
        if (!(height >= 80 && height <= 250 && weight >= 20 && weight <= 400)) return new Preview(null);
        double bmi = WeightEnergy.bmi(weight, height);
        int age = p.getDateOfBirth() == null ? 0 : Period.between(p.getDateOfBirth(), LocalDate.now()).getYears();
        boolean maintain = p.getGoal() == WeightGoal.MAINTAIN_WEIGHT;
        if (age < 18 || age > 120 || (!maintain && (p.getTargetWeight() == null ||
                p.getTargetWeight().doubleValue() < 20 || p.getTargetWeight().doubleValue() > 400)))
            return new Preview(bmi);
        double target = maintain ? weight : p.getTargetWeight().doubleValue();
        double remaining = p.getGoal() == WeightGoal.LOSE_WEIGHT ? weight - target : target - weight;
        return new Preview(bmi, options(p, age, remaining, EnergyFormula.PERCENT_V2),
                input.isCompareLegacy() ? options(p, age, remaining, EnergyFormula.FIXED_V1) : List.of());
    }

    private List<Option> options(UserProfileRequestDTO p, int age, double remaining, EnergyFormula formula) {
        return Arrays.stream(WeightPace.values()).map(pace -> {
            var draft = UserProfileResponseDTO.builder().age(age).gender(p.getGender()).activityLevel(p.getActivityLevel())
                    .energyFormula(formula)
                    .unintentionalWeightLoss(p.getUnintentionalWeightLoss()).gainReviewConfirmed(p.isGainReviewConfirmed())
                    .goal(p.getGoal()).pregnant(p.isPregnant()).specialDiet(p.isSpecialDiet()).weightPace(pace)
                    .weight(p.getWeight()).height(p.getHeight()).targetWeight(p.getTargetWeight()).build();
            var calculation = WeightEnergy.calculate(draft);
            var energy = calculation.energy();
            Double days = null;
            if (energy != null && p.getGoal() != WeightGoal.MAINTAIN_WEIGHT) {
                long gap = Math.abs(calculation.adjustmentKcal());
                if (remaining <= 0) days = 0.0;
                else if (gap > 0) days = remaining * 7700 / gap;
            }
            return new Option(pace, energy, days, calculation.nominalPercent(), calculation.adjustmentKcal(),
                    calculation.limitKcal(), calculation.capped(), calculation.unavailableReason());
        }).toList();
    }
}
