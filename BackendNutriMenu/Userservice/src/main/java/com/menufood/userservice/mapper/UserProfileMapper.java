package com.menufood.userservice.mapper;

import com.menufood.userservice.dto.request.UserProfileRequestDTO;
import com.menufood.userservice.dto.response.UserProfileResponseDTO;
import com.menufood.userservice.dto.response.WeightEnergy;
import com.menufood.userservice.entity.UserProfile;
import com.menufood.userservice.entity.EnergyFormula;
import com.menufood.userservice.entity.WeightGoal;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class UserProfileMapper {
    public void update(UserProfile profile, UserProfileRequestDTO request) {
        boolean gain = request.getGoal() == WeightGoal.GAIN_WEIGHT;
        Boolean lost = gain ? request.getUnintentionalWeightLoss() : null;
        boolean reviewed = gain && request.isGainReviewConfirmed() && lost != null
                && (lost || WeightEnergy.bmi(request.getWeight().doubleValue(), request.getHeight().doubleValue()) < 18.5);
        boolean percent = profile.getEnergyFormula() == EnergyFormula.PERCENT_V2 || request.isAcceptPercentageFormula();
        if (percent && (profile.getEnergyReviewStartedOn() == null || request.isRestartEnergyReview()
                || energyChanged(profile, request) || !Objects.equals(lost, profile.getUnintentionalWeightLoss())
                || reviewed != profile.isGainReviewConfirmed())) {
            profile.setEnergyReviewStartedOn(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")));
        }
        if (percent) profile.setEnergyFormula(EnergyFormula.PERCENT_V2);
        profile.setUnintentionalWeightLoss(lost);
        profile.setGainReviewConfirmed(reviewed);
        profile.setDateOfBirth(request.getDateOfBirth());
        profile.setGender(request.getGender());
        profile.setHeight(request.getHeight());
        profile.setWeight(request.getWeight());
        profile.setActivityLevel(request.getActivityLevel());
        profile.setGoal(request.getGoal());
        if (request.getWeightPace() != null) profile.setWeightPace(request.getWeightPace());
        profile.setTargetWeight(request.getTargetWeight());
        profile.setConfirmed(request.isConfirmed());
        profile.setStableType2Only(request.isStableType2Only());
        profile.setPregnant(request.isPregnant());
        profile.setSpecialDiet(request.isSpecialDiet());
        profile.getAllergies().clear();
        profile.getAllergies().addAll(normalize(request.getAllergies()));
        profile.getRestrictedIngredients().clear();
        profile.getRestrictedIngredients().addAll(normalize(request.getRestrictedIngredients()));
        profile.getPreferences().clear();
        profile.getPreferences().addAll(normalize(request.getPreferences()));
    }

    private boolean energyChanged(UserProfile p, UserProfileRequestDTO r) {
        return !Objects.equals(p.getDateOfBirth(), r.getDateOfBirth()) || p.getGender() != r.getGender()
                || changed(p.getHeight(), r.getHeight()) || changed(p.getWeight(), r.getWeight())
                || p.getActivityLevel() != r.getActivityLevel() || p.getGoal() != r.getGoal()
                || changed(p.getTargetWeight(), r.getTargetWeight())
                || (r.getWeightPace() != null && p.getWeightPace() != r.getWeightPace())
                || p.isConfirmed() != r.isConfirmed() || p.isStableType2Only() != r.isStableType2Only()
                || p.isSpecialDiet() != r.isSpecialDiet() || p.isPregnant() != r.isPregnant();
    }

    private boolean changed(BigDecimal a, BigDecimal b) {
        return a == null || b == null ? a != b : a.compareTo(b) != 0;
    }

    private Set<String> normalize(Set<String> values) {
        return values.stream().map(String::strip)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    public UserProfileResponseDTO toResponse(UserProfile profile) {
        return UserProfileResponseDTO.builder()
                .userId(profile.getUserId())
                .dateOfBirth(profile.getDateOfBirth())
                .age(Period.between(profile.getDateOfBirth(), LocalDate.now()).getYears())
                .gender(profile.getGender())
                .height(profile.getHeight())
                .weight(profile.getWeight())
                .activityLevel(profile.getActivityLevel())
                .goal(profile.getGoal())
                .weightPace(profile.getWeightPace())
                .energyFormula(profile.getEnergyFormula())
                .unintentionalWeightLoss(profile.getUnintentionalWeightLoss())
                .gainReviewConfirmed(profile.isGainReviewConfirmed())
                .energyReviewStartedOn(profile.getEnergyReviewStartedOn())
                .targetWeight(profile.getTargetWeight())
                .confirmed(profile.isConfirmed())
                .stableType2Only(profile.isStableType2Only())
                .pregnant(profile.isPregnant())
                .specialDiet(profile.isSpecialDiet())
                .version(profile.getVersion())
                .allergies(new LinkedHashSet<>(profile.getAllergies()))
                .restrictedIngredients(new LinkedHashSet<>(profile.getRestrictedIngredients()))
                .preferences(new LinkedHashSet<>(profile.getPreferences()))
                .updatedAt(profile.getUpdatedAt())
                .build();
    }
}
