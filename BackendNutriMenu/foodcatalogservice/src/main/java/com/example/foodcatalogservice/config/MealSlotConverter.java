package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.entity.enums.MealSlot;
import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

@Component
public class MealSlotConverter implements Converter<String, MealSlot> {
    @Override
    public MealSlot convert(String value) {
        return value.isBlank() ? null : MealSlot.fromValue(value.trim());
    }
}
