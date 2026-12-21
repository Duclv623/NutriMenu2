package com.example.mealoptimizerservice.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;

/** Echoed only after the user accepts these exact calendar entries for this dish and date. */
public record RepeatConfirmation(@NotNull LocalDate date, @NotBlank String dishId,
                                 @NotNull @Size(min=1, max=4) List<@NotNull @Valid Occurrence> occurrences) {
    public record Occurrence(@NotNull LocalDate date, @NotNull Boolean completed) {}
}
