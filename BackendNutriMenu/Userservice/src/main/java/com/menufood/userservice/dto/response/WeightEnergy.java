package com.menufood.userservice.dto.response;

import com.menufood.userservice.entity.Gender;
import com.menufood.userservice.entity.EnergyFormula;
import com.menufood.userservice.entity.WeightGoal;
import com.menufood.userservice.entity.WeightPace;

/** Daily kcal estimates for adult weight management, using the original Harris–Benedict coefficients. */
public record WeightEnergy(long bmrKcal, long maintenanceKcal, long targetKcal) {
    public static WeightEnergy estimate(UserProfileResponseDTO profile) {
        if (!profile.isConfirmed() || !profile.isStableType2Only()) return null;
        return preview(profile);
    }

    public record Calculation(WeightEnergy energy, int nominalPercent, long adjustmentKcal, int limitKcal,
                              boolean capped, String unavailableReason) {
        private static Calculation unavailable(String reason) {
            return new Calculation(null, 0, 0, 0, false, reason);
        }
    }

    public static double bmi(double weight, double height) {
        return weight * 10000 / (height * height);
    }

    public static String gainIssue(double bmi, EnergyFormula formula, Boolean lost, boolean reviewed) {
        if (bmi < 16) return "Với BMI dưới 16, hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng.";
        if (lost == null && (formula != EnergyFormula.FIXED_V1 || bmi < 18.5))
            return "Hãy cho biết bạn có sụt cân ngoài ý muốn hay không.";
        if ((bmi < 18.5 || Boolean.TRUE.equals(lost)) && !reviewed)
            return "Hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng và xác nhận trước khi lập kế hoạch tăng cân.";
        return null;
    }

    // Draft estimates can be compared before confirmation. Only estimate() supplies a saved target.
    public static WeightEnergy preview(UserProfileResponseDTO profile) {
        return calculate(profile).energy();
    }

    public static Calculation calculate(UserProfileResponseDTO profile) {
        if (profile.getAge() < 18 || profile.getAge() > 120 || profile.isPregnant() || profile.isSpecialDiet()
                || profile.getGender() == null || profile.getGender() == Gender.OTHER
                || profile.getHeight() == null || profile.getWeight() == null
                || profile.getActivityLevel() == null || profile.getGoal() == null)
            return Calculation.unavailable("Hồ sơ chưa đủ thông tin hoặc ngoài phạm vi hỗ trợ.");

        double height = profile.getHeight().doubleValue(); // cm
        double weight = profile.getWeight().doubleValue(); // kg
        if (height <= 0 || weight <= 0) return Calculation.unavailable("Hãy kiểm tra chiều cao và cân nặng.");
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
        if (goal != WeightGoal.MAINTAIN_WEIGHT && (profile.getTargetWeight() == null || profile.getTargetWeight().signum() <= 0))
            return Calculation.unavailable("Hãy nhập cân nặng mục tiêu.");
        double targetWeight = profile.getTargetWeight() == null ? weight : profile.getTargetWeight().doubleValue();
        boolean losing = goal == WeightGoal.LOSE_WEIGHT && weight > targetWeight;
        boolean gaining = goal == WeightGoal.GAIN_WEIGHT && weight < targetWeight;
        double bmi = bmi(weight, height);
        if (bmi < 16) return Calculation.unavailable("Với BMI dưới 16, hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng.");
        if (losing && bmi(targetWeight, height) < 18.5)
            return Calculation.unavailable("Mục tiêu giảm cân dẫn đến BMI dưới 18,5.");
        if (gaining) {
            String issue = gainIssue(bmi, profile.getEnergyFormula(), profile.getUnintentionalWeightLoss(), profile.isGainReviewConfirmed());
            if (issue != null) return Calculation.unavailable(issue);
        }
        WeightPace pace = profile.getWeightPace() == null ? WeightPace.MODERATE : profile.getWeightPace();
        boolean legacy = profile.getEnergyFormula() == EnergyFormula.FIXED_V1;
        int percent = legacy ? 0 : gaining ? pace.gainPercent : losing ? pace.lossPercent : 0;
        long raw = legacy ? pace.limitKcal : Math.round(maintenance * percent / 100.0);
        long delta = (gaining ? 1 : losing ? -1 : 0) * Math.min(raw, pace.limitKcal);
        long target = maintenance + delta;
        String reason = target <= 1200 || target > 3500
                ? "Mức năng lượng ngoài phạm vi hỗ trợ (trên 1.200 đến 3.500 kcal/ngày)." : null;
        WeightEnergy energy = reason == null ? new WeightEnergy(Math.round(bmr), maintenance, target) : null;
        return new Calculation(energy, percent, delta, pace.limitKcal, !legacy && raw >= pace.limitKcal, reason);
    }
}
