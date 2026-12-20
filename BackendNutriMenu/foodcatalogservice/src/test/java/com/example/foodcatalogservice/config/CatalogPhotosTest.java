package com.example.foodcatalogservice.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.*;

class CatalogPhotosTest {
    private JsonNode read(String name) throws IOException {
        try (var input = new ClassPathResource("catalog/" + name).getInputStream()) {
            return new ObjectMapper().readTree(input);
        }
    }

    @Test
    void everyWorkbookDishHasABundledPhotoAndSource() throws IOException {
        var dishes = read("food-catalog-vi-qa.json").required("dishes");
        var photos = read("dish-photos.json");
        assertEquals(690, dishes.size());
        assertEquals(dishes.size(), photos.size());
        for (var dish : dishes) {
            var code = dish.required("code").asString();
            var photo = photos.required(code);
            assertEquals(dish.required("nameVi"), photo.required("nameVi"), code);
            assertFalse(photo.required("credit").asString().isBlank(), code);
            assertTrue(photo.required("sourceUrl").asString().matches("https?://.+"), code);
            String path = "/food-images/" + code + ".webp";
            assertEquals("/api" + path, dish.required("imageUrl").asString(), code);
            try (var input = new ClassPathResource("static" + path).getInputStream()) {
                String header = new String(input.readNBytes(12), StandardCharsets.ISO_8859_1);
                assertTrue(header.startsWith("RIFF") && header.endsWith("WEBP"), code);
            }
        }
    }
}
