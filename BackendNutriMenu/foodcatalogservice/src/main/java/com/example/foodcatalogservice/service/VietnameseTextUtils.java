package com.example.foodcatalogservice.service;


import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

public class VietnameseTextUtils {
    private static final Pattern DIACRITICS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");

    public static String removeAccents(String input) {
        if (input == null || input.isBlank()) return "";
        String temp = Normalizer.normalize(input.trim().toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return DIACRITICS.matcher(temp).replaceAll("")
                .replace('đ', 'd')
                .replaceAll("\\s+", " ");
    }
}
