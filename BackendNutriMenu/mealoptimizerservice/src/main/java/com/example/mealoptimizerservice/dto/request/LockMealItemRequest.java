package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.constraints.*;
import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class LockMealItemRequest {
    @NotNull
    private Boolean isLocked;
}
