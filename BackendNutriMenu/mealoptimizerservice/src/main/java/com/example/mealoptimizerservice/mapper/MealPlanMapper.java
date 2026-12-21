package com.example.mealoptimizerservice.mapper;

import com.example.mealoptimizerservice.client.MealAccountClient.*;
import com.example.mealoptimizerservice.dto.response.*;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO.*;
import com.example.mealoptimizerservice.entity.enums.MealItemStatus;
import com.example.mealoptimizerservice.entity.enums.EnergyBand;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.*;
import java.util.*;
import java.time.ZoneId;

@Component
@RequiredArgsConstructor
public class MealPlanMapper {
    private final ObjectMapper json;

    public PersonalMealPlanResponseDTO toResponse(MealAccount account, MealPlanResponse raw) {
        if (raw.getUserId() != account.serviceUserId()) throw new IllegalStateException("Meal plan owner mismatch");
        List<Item> items = new ArrayList<>();
        List<Item> skipped = new ArrayList<>();
        raw.getMealsBySlot().forEach((slot, rows) -> {
            String meal = slot.name().toLowerCase(Locale.ROOT);
            for (var row : rows) {
                var destination = row.getStatus() == MealItemStatus.SKIPPED ? skipped : items;
                var nutrition = new Nutrition(row.getCaloriesKcal(), row.getNetCarbG(), row.getProteinG(),
                        row.getFatG(), row.getFiberG(), row.getSodiumMg());
                destination.add(new Item(row.getDishNameVi(), row.getItemId().toString(), row.getDishId().toString(), meal,
                        row.getServingMultiplier(), Boolean.TRUE.equals(row.getIsLocked()),
                        row.getStatus() == MealItemStatus.COMPLETED, nutrition, row.getGlycemicLoad(),
                        row.getCholesterolMg()));
            }
        });
        String id = raw.getPlanId().toString();
        PlanMetadata legacy = account.previousPlans().get(id);
        long profileVersion = raw.getSourceProfileVersion() != null ? raw.getSourceProfileVersion()
                : legacy == null ? 0 : legacy.profileVersion();
        String created = legacy != null ? legacy.createdAt() : raw.getCreatedAt() == null ? ""
                : raw.getCreatedAt().atZone(ZoneId.systemDefault()).toInstant().toString();
        List<String> notes = new ArrayList<>(raw.getMedicalWarnings());
        boolean type2Reference = raw.getMainMealCarbsLimitG() != null;
        if (raw.isCombinedType2()) {
            notes.add("Thực đơn tham khảo cho đái tháo đường típ 2. GI và GL có thể là số liệu ước tính theo khẩu phần. Hãy kiểm tra thành phần và nhãn dị ứng trước khi dùng. Thực đơn không thay thế tư vấn của chuyên gia dinh dưỡng.");
            if (raw.getActualSodiumMg() == null || raw.getActualCholesterolMg() == null)
                notes.add("Thiếu số liệu natri hoặc cholesterol. Hệ thống chỉ kiểm tra được phần có dữ liệu, chưa xác nhận tổng cả ngày.");
            if (raw.getActualFiberG() == null) notes.add("Chưa đủ số liệu để xác nhận tổng chất xơ.");
        } else if (raw.isTeamRecipe()) {
            notes.add("Thực đơn cũ theo công thức nhóm có thể thiếu GI hoặc GL. Kiểm tra nhãn gia vị và nguy cơ tiếp xúc chéo.");
        } else if (type2Reference) {
            notes.add("Thực đơn cũ dùng giới hạn Carbs tại thời điểm tạo. Chưa xác nhận GL của cả bữa theo quy tắc V1.");
        } else if (raw.isGeneralReference()) {
            notes.add("Thực đơn dùng dữ liệu Viện Dinh dưỡng. GI/GL và thành phần nguyên liệu chưa được xác minh.");
        }
        if ((raw.isCombinedType2() || type2Reference) && !account.profile().allergies().isEmpty())
            notes.add("Chỉ sàng lọc theo thành phần đã ghi. Hãy kiểm tra nhãn sản phẩm, gia vị và nguy cơ tiếp xúc chéo trước khi dùng.");
        return new PersonalMealPlanResponseDTO(id, raw.getPlanDate().toString(), profileVersion, raw.getVersion() + 1,
                items, raw.getSolverStatus().name(), "api", raw.getTargetCaloriesKcal(), notes,
                skipped, raw.getUserRating(), raw.getUserFeedback(), created, raw.isValidationPassed(),
                Objects.toString(raw.getChangeSignature(), ""), raw.isCombinedType2() ? "COMBINED_TYPE2" : raw.isTeamRecipe() ? "TEAM_TYPE2_REFERENCE" : type2Reference ? "TYPE2_REFERENCE"
                : raw.isGeneralReference() ? "GENERAL_REFERENCE" : "MEDICAL",
                raw.getMainMealCarbsLimitG(), raw.getSnackCarbsLimitG(), raw.getEnergyPolicyVersion(),
                raw.getEnergyTolerancePct(), raw.getMinEnergyKcal(), raw.getMaxEnergyKcal(),
                raw.getActualCholesterolMg(), raw.getActualTotalGl());
    }

    private ObjectNode object(Object... values) {
        ObjectNode result = json.createObjectNode();
        for (int i = 0; i < values.length; i += 2) result.set((String) values[i], json.valueToTree(values[i + 1]));
        return result;
    }

    private ObjectNode macroRange(EnergyBand.Macro macro) {
        return object("minimum", macro.minPct(), "maximum", macro.maxPct());
    }

    private ObjectNode snapshotTarget(PersonalMealPlanResponseDTO plan, MealPlanResponse saved) {
        var points = object("energy_kcal", plan.target());
        var target = object("version", Long.toString(plan.version()), "sourceRefs", List.of("Meal Optimizer targetCaloriesKcal"),
                "bounds", object(), "pointTargets", points);
        if (saved.isCombinedType2()) {
            var band = EnergyBand.forTemplate(saved.getTemplateCode());
            target.set("energyPercent", object("carbohydrate_g", macroRange(band.carb),
                    "protein_g", macroRange(band.protein), "fat_g", macroRange(band.fat)));
            target.set("pointTargets", object("energy_kcal", plan.target(), "carbohydrate_g", saved.getTargetNetCarbG(),
                    "protein_g", saved.getTargetProteinG(), "fat_g", saved.getTargetFatG()));
        }
        return target;
    }

    public ObjectNode snapshot(Profile profile, PersonalMealPlanResponseDTO plan, Map<String, JsonNode> dishes,
                               MealPlanResponse saved) {
        boolean reference = !"MEDICAL".equals(plan.planningMode());
        ArrayNode items = json.createArrayNode();
        ObjectNode totals = object("energyKcal", 0, "carbohydrateG", 0, "proteinG", 0, "fatG", 0, "fiberG", 0, "sodiumMg", 0);
        for (Item item : plan.items()) {
            JsonNode dish = dishes.get(item.dishId());
            boolean teamDish = Set.of("NHOM_RECIPE", "INGREDIENT_SUM_PER_SERVING")
                    .contains(dish.path("nutritionBasis").asText(""));
            ArrayNode ingredients = json.createArrayNode();
            dish.path("recipeBreakdown").forEach(i -> ingredients.add(object("id", i.path("ingredientId").asText(),
                    "name", i.path("ingredientNameVi"), "gramsPerServing", i.get("rawWeightG"),
                    "sourceAmount", i.get("sourceAmountText"))));
            Nutrition n = item.nutrition();
            ObjectNode nutrients = object("energyKcal", n.energyKcal(), "carbohydrateG", n.netCarbG(), "proteinG", n.proteinG(),
                    "fatG", n.fatG(), "fiberG", n.fiberG(), "sodiumMg", n.sodiumMg());
            nutrients.properties().forEach(entry -> {
                JsonNode previous = totals.path(entry.getKey());
                if (previous.isNumber() && entry.getValue().isNumber())
                    totals.put(entry.getKey(), previous.asDouble() + entry.getValue().asDouble());
                else totals.putNull(entry.getKey());
            });
            String meal = item.meal().toUpperCase(Locale.ROOT);
            List<String> sources = new ArrayList<>(List.of("Food Catalog: " + dish.path("code").asText(), "Meal Optimizer: " + plan.id()));
            if (reference && dish.path("sourceUrl").isTextual()) sources.add(dish.path("sourceUrl").asText());
            String name = item.name() == null || item.name().isBlank() ? dish.path("nameVi").asText("Món " + item.dishId()) : item.name();
            items.add(object("id", item.id(), "recipeId", item.dishId(), "recipeVersion", "unversioned", "name", name,
                    "mealType", meal, "portionId", item.id(), "amount", item.servingMultiplier(), "unit", "serving", "state", "unknown",
                    "locked", item.locked(),
                    "nutritionBasis", teamDish ? "raw_ingredients_estimate" : reference ? "as_consumed" : "raw_ingredients_estimate",
                    "carbohydrateDefinition", teamDish ? "AVAILABLE_CARB_ESTIMATE" : reference ? "UNSPECIFIED_SOURCE_CARBS" : null,
                    "nutrients", nutrients, "ingredients", ingredients, "ingredientsComplete", !ingredients.isEmpty(),
                    "dishRole", dish.get("role"), "catalogCode", dish.get("code"), "sourceRecordId", dish.get("sourceRecordId"),
                    "ingredientBasis", teamDish ? "raw" : "source",
                    "preparationSteps", "catalog_recipe".equals(dish.path("preparationGuideKind").asText())
                            ? dish.path("preparationSteps") : dish.path("recipePreparation").asText("").isBlank()
                            ? List.of() : List.of(dish.path("recipePreparation").asText()),
                    "sourceRefs", sources));
        }
        return object("dataMode", "http", "profile", object("profileVersion", profile.version() + 1,
                "age", profile.age(), "gender", profile.gender(), "height", profile.height(), "weight", profile.weight(),
                "activityLevel", profile.activityLevel(), "goal", profile.goal(), "allergies", profile.allergies(),
                "restrictedIngredients", profile.excludedFoods(), "scopeStatus", "unknown", "restrictionsResolved", false),
                "plan", object("id", plan.id(), "version", plan.version(), "profileVersion", plan.profileVersion() + 1,
                        "planningMode", plan.planningMode(),
                        "skippedMeals", plan.skippedItems().stream().map(i -> i.meal().toUpperCase(Locale.ROOT)).distinct().toList(),
                        "catalogVersion", "java-catalog-unversioned", "date", plan.date(), "solverStatus", plan.solverStatus(), "validationPassed", false,
                        "limitations", List.of("Dinh dưỡng lấy từ thực đơn đã lưu. Nguyên liệu và cách chuẩn bị lấy từ danh mục hiện tại, chưa có phiên bản công thức tại ngày lập lịch.",
                                "Chưa xác nhận đầy đủ ràng buộc cá nhân."),
                        "target", snapshotTarget(plan, saved), "items", items, "totals", totals));
    }
}
