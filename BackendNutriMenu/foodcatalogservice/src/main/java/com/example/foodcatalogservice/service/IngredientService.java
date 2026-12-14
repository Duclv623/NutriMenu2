package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.dto.request.UpsertIngredientRequest;
import com.example.foodcatalogservice.dto.request.UpsertYieldFactorRequest;
import com.example.foodcatalogservice.dto.response.BulkImportReportResponse;
import com.example.foodcatalogservice.dto.response.CascadeRecalculationResponse;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.YieldRetentionFactor;
import com.example.foodcatalogservice.entity.enums.GiLevel;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import com.example.foodcatalogservice.exception.ResourceNotFoundException;
import com.example.foodcatalogservice.dao.repository.DishIngredientRepository;
import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dao.repository.IngredientRepository;
import com.example.foodcatalogservice.dao.repository.YieldFactorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class IngredientService {
    private final org.springframework.transaction.support.TransactionTemplate transactions;
    private final IngredientRepository ingredientRepository;
    private final DishIngredientRepository dishIngredientRepository;
    private final DishRepository dishRepository;
    private final YieldFactorRepository yieldFactorRepository;
    private final NutritionCalculationEngine calculationEngine;

    @Transactional(readOnly = true)
    public List<Ingredient> searchRecipeIngredients(String keyword) {
        return ingredientRepository.searchRecipeIngredients(VietnameseTextUtils.removeAccents(keyword),
                PageRequest.of(0, 30));
    }

    @Transactional
    public Ingredient createIngredient(UpsertIngredientRequest req) {
        if (ingredientRepository.findByVfcCode(req.getVfcCode()).isPresent()) {
            throw new BusinessRuleException(HttpStatus.CONFLICT, "Mã VFC đã tồn tại: " + req.getVfcCode());
        }
        Ingredient ing = new Ingredient();
        applyIngredientFields(ing, req);
        return ingredientRepository.save(ing);
    }

    @Transactional
    public Ingredient updateIngredientAndCascade(Long id, UpsertIngredientRequest req) {
        Ingredient ing = ingredientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nguyên liệu ID: " + id));
        if (!req.getVfcCode().equals(ing.getVfcCode()) && ingredientRepository.findByVfcCode(req.getVfcCode()).isPresent())
            throw new BusinessRuleException(HttpStatus.CONFLICT, "Mã VFC đã tồn tại: " + req.getVfcCode());
        applyIngredientFields(ing, req);
        Ingredient saved = ingredientRepository.save(ing);
        recalculateDishesContainingIngredient(id);
        return saved;
    }

    @Transactional(readOnly = true)
    public Page<Ingredient> searchIngredients(IngredientGroup group, GiLevel giLevel, String keyword, int page, int size) {
        String normalizedKw = VietnameseTextUtils.removeAccents(keyword);
        return ingredientRepository.searchIngredients(group, giLevel, normalizedKw, PageRequest.of(page, size));
    }

    @Transactional
    public void deleteIngredientSafely(Long id) {
        Ingredient ingredient = ingredientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nguyên liệu ID: " + id));
        requireEditable(ingredient);
        if (dishIngredientRepository.existsByIngredientId(id)) {
            throw new BusinessRuleException(HttpStatus.CONFLICT,
                    "Không thể xóa nguyên liệu này vì đang nằm trong công thức của một hoặc nhiều món ăn!");
        }
        ingredientRepository.delete(ingredient);
    }

    public BulkImportReportResponse bulkImportIngredients(List<UpsertIngredientRequest> items) {
        int inserted = 0;
        int updated = 0;
        List<String> errors = new ArrayList<>();

        for (int i = 0; i < items.size(); i++) {
            UpsertIngredientRequest req = items.get(i);
            try {
                boolean wasUpdated = Boolean.TRUE.equals(transactions.execute(status -> {
                    Optional<Ingredient> existing = ingredientRepository.findByVfcCode(req.getVfcCode());
                    Ingredient ingredient = existing.orElseGet(Ingredient::new);
                    applyIngredientFields(ingredient, req);
                    ingredientRepository.save(ingredient);
                    if (existing.isPresent()) {
                        recalculateDishesContainingIngredient(ingredient.getId());
                    }
                    return existing.isPresent();
                }));
                if (wasUpdated) updated++;
                else inserted++;
            } catch (Exception e) {
                errors.add("Dòng " + (i + 1) + " (" + (req == null ? "?" : req.getVfcCode()) + "): " + e.getMessage());
            }
        }
        return BulkImportReportResponse.builder()
                .totalProcessed(items.size())
                .insertedCount(inserted)
                .updatedCount(updated)
                .errors(errors)
                .build();
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public YieldRetentionFactor upsertYieldFactor(UpsertYieldFactorRequest req) {
        YieldRetentionFactor yrf = yieldFactorRepository
                .findRule(req.getIngredientId(), req.getIngredientGroup(), req.getCookingMethod())
                .orElseGet(YieldRetentionFactor::new);
        yrf.setIngredientId(req.getIngredientId());
        yrf.setIngredientGroup(req.getIngredientGroup());
        yrf.setCookingMethod(req.getCookingMethod());
        yrf.setYieldFactor(req.getYieldFactor());
        yrf.setOilAbsorptionPct(req.getOilAbsorptionPct());
        return yieldFactorRepository.save(yrf);
    }

    @Transactional(readOnly = true)
    public List<YieldRetentionFactor> getAllYieldFactors() {
        return yieldFactorRepository.findAll();
    }

    @Transactional
    public CascadeRecalculationResponse recalculateDishesContainingIngredient(Long ingredientId) {
        Ingredient ing = ingredientRepository.findById(ingredientId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nguyên liệu ID: " + ingredientId));

        List<Long> dishIds = dishIngredientRepository.findDishIdsByIngredientId(ingredientId);
        List<Dish> affectedDishes = dishRepository.findAllById(dishIds);
        List<String> updatedCodes = new ArrayList<>();
        List<String> skippedCodes = new ArrayList<>();

        for (Dish dish : affectedDishes) {
            if (dish.isRecipeLocked()) {
                skippedCodes.add(dish.getCode());
                continue;
            }
            calculationEngine.computeNutritionAndMedicalTags(dish, dish.getIngredients());
            dishRepository.save(dish);
            updatedCodes.add(dish.getCode());
        }
        return CascadeRecalculationResponse.builder()
                .ingredientId(ing.getId())
                .ingredientName(ing.getNameVi())
                .affectedDishesCount(updatedCodes.size())
                .updatedDishCodes(updatedCodes)
                .skippedDishesCount(skippedCodes.size())
                .skippedDishCodes(skippedCodes)
                .build();
    }

    private static void requireEditable(Ingredient ingredient) {
        if (ingredient.isSourceLocked())
            throw new BusinessRuleException(HttpStatus.CONFLICT,
                    "Nguyên liệu nguồn chỉ được tra cứu. Hãy tạo nguyên liệu mới với mã VFC khác.");
    }

    private void applyIngredientFields(Ingredient ing, UpsertIngredientRequest req) {
        requireEditable(ing);
        ing.setVfcCode(req.getVfcCode());
        ing.setNameVi(req.getNameVi());
        ing.setIngredientGroup(req.getIngredientGroup());
        if (req.getEdiblePortionPct() != null) ing.setEdiblePortionPct(req.getEdiblePortionPct());
        ing.setCaloriesPer100g(req.getCaloriesPer100g());
        ing.setTotalCarbG(req.getTotalCarbG());
        ing.setFiberG(req.getFiberG());
        ing.setProteinG(req.getProteinG());
        ing.setFatG(req.getFatG());
        ing.setCholesterolMg(req.getCholesterolMg() != null ? req.getCholesterolMg() : BigDecimal.ZERO);
        ing.setSodiumMg(req.getSodiumMg() != null ? req.getSodiumMg() : BigDecimal.ZERO);
        ing.setGiValue(req.getGiValue());
        ing.setAllergenTags(req.getAllergenTags() != null ? new HashSet<>(req.getAllergenTags()) : new HashSet<>());
    }
}
