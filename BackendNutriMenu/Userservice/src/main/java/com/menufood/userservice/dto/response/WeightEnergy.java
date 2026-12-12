package com.menufood.userservice.dto.response;

import com.menufood.userservice.entity.Gender;
import com.menufood.userservice.entity.WeightGoal;
import com.menufood.userservice.entity.WeightPace;

/** Daily kcal estimates for adult weight management, using the original Harris–Benedict coefficients. */
public record WeightEnergy(long bmrKcal, long maintenanceKcal, long targetKcal) {
    public static WeightEnergy estimate(UserProfileResponseDTO profile) {
        if (!profile.isConfirmed() || !profile.isStableType2Only()) return null;
        return preview(profile);
    }

    // Draft estimates can be compared before confirmation. Only estimate() supplies a saved target.
    public static WeightEnergy preview(UserProfileResponseDTO profile) {
        if (profile.getAge() < 18 || profile.isPregnant() || profile.isSpecialDiet()
                || profile.getGender() == null || profile.getGender() == Gender.OTHER
                || profile.getHeight() == null || profile.getWeight() == null
                || profile.getActivityLevel() == null || profile.getGoal() == null) return null;

        double height = profile.getHeight().doubleValue(); // cm
        double weight = profile.getWeight().doubleValue(); // kg
        if (height <= 0 || weight <= 0) return null;
        int age = profile.getAge();
        double bmr = profile.getGender() == Gender.MALE
                ? 66.47 + 13.75 * weight + 5.003 * height - 6.755 * age
                : 655.1 + 9.563 * weight + 1.85 * height - 4.676 * age;
        double factor = switch (profile.getActivityLevel()) {
            case SEDENTARY -> 1.2;
            case LIGHT -> 1.375;
            case MODERATE -> 1.55;
            case HIGH -> 1.725;
            case VERY_HIGH -> 1.9;
        };
        long maintenance = Math.round(bmr * factor);
        WeightGoal goal = profile.getGoal();
        if (goal != WeightGoal.MAINTAIN_WEIGHT && profile.getTargetWeight() == null) return null;
        double targetWeight = profile.getTargetWeight() == null ? weight : profile.getTargetWeight().doubleValue();
        boolean losing = goal == WeightGoal.LOSE_WEIGHT && weight > targetWeight;
        boolean gaining = goal == WeightGoal.GAIN_WEIGHT && weight < targetWeight;
        double heightSquared = height * height / 10000;
        if (weight / heightSquared < 16 || (losing && targetWeight / heightSquared < 18.5)) return null;
        int offset = profile.getWeightPace() == null ? WeightPace.MODERATE.kcal : profile.getWeightPace().kcal;
        long target = maintenance + (gaining ? offset : losing ? -offset : 0);
        return target <= 1200 || target > 3500 ? null : new WeightEnergy(Math.round(bmr), maintenance, target);
    }
}
