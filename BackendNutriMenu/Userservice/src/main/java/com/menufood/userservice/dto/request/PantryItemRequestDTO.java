package com.menufood.userservice.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PantryItemRequestDTO(@NotBlank @Size(max = 200) String name) {}
