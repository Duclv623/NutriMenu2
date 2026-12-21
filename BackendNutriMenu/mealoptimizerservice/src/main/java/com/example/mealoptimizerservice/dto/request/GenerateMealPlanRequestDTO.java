package com.example.mealoptimizerservice.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.*;
import java.time.LocalDate;

public record GenerateMealPlanRequestDTO(
        @NotNull LocalDate date,
        Integer days,
        @NotNull @PositiveOrZero Long profileVersion,
        @Positive Long includeDishId,
        @jakarta.validation.Valid RepeatConfirmation repeatConfirmation) {

    public GenerateMealPlanRequestDTO(LocalDate date, Integer days, Long profileVersion, Long includeDishId) {
        this(date, days, profileVersion, includeDishId, null);
    }

    public GenerateMealPlanRequestDTO {
        if (days == null) days = 1;
    }

    @JsonIgnore
    @AssertTrue(message = "Chỉ hỗ trợ tạo thực đơn cho 1 hoặc 7 ngày.")
    public boolean isValidDuration() {
        return days == 1 || days == 7;
    }

    // Reject obsolete manual targets even when the application ignores unknown JSON fields.
    @JsonAnySetter
    public void rejectUnknownField(String field, Object value) {
        throw new IllegalArgumentException("Thông số tạo thực đơn không được hỗ trợ.");
    }
}
