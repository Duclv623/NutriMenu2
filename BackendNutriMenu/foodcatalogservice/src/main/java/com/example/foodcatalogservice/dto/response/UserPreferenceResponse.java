package com.example.foodcatalogservice.dto.response;

import java.util.List;

public record UserPreferenceResponse(List<String> favorites, List<String> disliked) {}
