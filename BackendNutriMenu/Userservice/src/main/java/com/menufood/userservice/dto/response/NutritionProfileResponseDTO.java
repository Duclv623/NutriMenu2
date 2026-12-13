package com.menufood.userservice.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.entity.EnergyFormula;

public record NutritionProfileResponseDTO(
        String name, String dateOfBirth, int age, String gender,
        BigDecimal height, BigDecimal weight, BigDecimal targetWeight,
        String activityLevel, String goal, Set<String> allergies, Set<String> excludedFoods,
        String preferences, boolean confirmed, boolean pregnant, boolean specialDiet, boolean stableType2Only, long version,
        WeightPace weightPace, WeightEnergy weightEnergy, EnergyFormula energyFormula,
        Boolean unintentionalWeightLoss, boolean gainReviewConfirmed, LocalDate energyReviewStartedOn) {
    public String getMealProfileIssue() {
        if (age == 0) return "Hãy hoàn tất hồ sơ dinh dưỡng trước khi tạo thực đơn.";
        if (age < 18) return "Chức năng tạo thực đơn dành cho người từ đủ 18 tuổi.";
        if (pregnant || specialDiet)
            return "Ứng dụng chưa hỗ trợ tạo thực đơn cho người mang thai hoặc có chế độ ăn đặc biệt.";
        if (!stableType2Only)
            return "Chỉ hỗ trợ người mắc đái tháo đường típ 2 ổn định, đã xác nhận không có bệnh kèm trong hồ sơ. Nếu chưa rõ, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.";
        if (!confirmed) return "Hãy kiểm tra thông tin sức khỏe, dị ứng và thực phẩm không ăn, sau đó xác nhận và lưu hồ sơ.";
        if (weightEnergy == null && "gain".equals(goal) && targetWeight.compareTo(weight) > 0) {
            String issue = WeightEnergy.gainIssue(WeightEnergy.bmi(weight.doubleValue(), height.doubleValue()),
                    energyFormula, unintentionalWeightLoss, gainReviewConfirmed);
            if (issue != null) return issue;
        }
        if (weightEnergy == null)
            return "Chưa có mức năng lượng phù hợp để tạo thực đơn. Hãy kiểm tra số đo, mức vận động và mục tiêu cân nặng.";
        return "";
    }
}
