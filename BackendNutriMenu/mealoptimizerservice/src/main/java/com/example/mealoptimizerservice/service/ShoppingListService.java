package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.client.MealAccountClient.PantryItem;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO.Item;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.MathContext;
import java.text.Collator;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

import static com.example.mealoptimizerservice.service.ShoppingRules.*;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

@Service
@RequiredArgsConstructor
public class ShoppingListService {
    private final MealAccountClient accounts;
    private final PersonalMealPlanService meals;
    private final FoodCatalogIntegrationClient catalog;
    private final ObjectMapper json;

    public record PlanRef(String id, String date) {}
    public record Part(String key, String date, String dish, BigDecimal amount, String description,
                       boolean bought, boolean estimated) {}
    public record Row(String id, String pantryKey, String name, Section section, String unit, String basis,
                      List<Part> parts, BigDecimal totalAmount, BigDecimal purchaseAmount, boolean rounded,
                      boolean bought) {}
    public record Group(Section section, String label, List<Row> rows) {}
    public record Summary(List<PlanRef> included, List<String> missing, List<Group> groups,
                          int total, int done, int remaining, int mealCount, Set<String> warnings,
                          boolean estimated, boolean hasSource, Set<String> checked, List<String> originalChecked,
                          List<PantryItem> pantry) {}

    public Summary shopping(String token, LocalDate from, LocalDate to, Long planId, boolean includeCompleted) {
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days < 1 || days > 7 || (planId != null && planId <= 0))
            throw new OptimizerBusinessException(BAD_REQUEST, "Chọn khoảng đi chợ từ 1 đến 7 ngày và mã thực đơn hợp lệ.");
        var account = accounts.account(token);
        var available = meals.inRange(account, from, to);
        var included = new ArrayList<PersonalMealPlanResponseDTO>();
        var missing = new ArrayList<String>();
        for (int i = 0; i < days; i++) {
            String date = from.plusDays(i).toString();
            var options = available.stream().filter(p -> p.date().equals(date))
                    .filter(p -> !Set.of("INFEASIBLE", "UNKNOWN", "MODEL_INVALID").contains(p.solverStatus())).toList();
            if (options.isEmpty()) missing.add(date);
            else included.add(options.stream().filter(p -> p.id().equals(String.valueOf(planId))).findFirst()
                    .orElse(options.getFirst()));
        }
        var ids = included.stream().flatMap(p -> p.items().stream()).map(Item::dishId).collect(Collectors.toSet());
        var recipes = new HashMap<String, JsonNode>();
        catalog.shoppingRecipes(token, ids).forEach(food -> recipes.put(text(food, "id"), food));
        return summarize(included, missing, recipes, accounts.checkedShopping(token), accounts.pantry(token), includeCompleted);
    }

    private record Line(Ingredient ingredient, Item item, String dish, BigDecimal multiplier) {}
    private record RowKey(String id, String pantryKey, String name, Section section, String unit, String basis) {}

    Summary summarize(List<PersonalMealPlanResponseDTO> plans, List<String> missing, Map<String, JsonNode> recipes,
                      List<String> checked, List<PantryItem> pantry, boolean includeCompleted) {
        var stock = pantry.stream().map(PantryItem::key).collect(Collectors.toSet());
        var migrated = new LinkedHashSet<>(checked);
        var warnings = new LinkedHashSet<String>();
        var rows = new LinkedHashMap<String, List<Part>>();
        var keys = new LinkedHashMap<String, RowKey>();
        int count = 0;
        boolean estimated = false, hasSource = false;
        for (var plan : plans) {
            var lines = new ArrayList<Line>();
            boolean completeRecipeData = true;
            // The mapper separates skipped items. Completed items still participate in key migration.
            for (var item : plan.items()) {
                boolean visible = includeCompleted || !item.completed();
                if (visible) count++;
                var food = recipes.get(item.dishId());
                if (food == null || item.servingMultiplier() == null || item.servingMultiplier().signum() <= 0) {
                    if (visible) warnings.add(Objects.toString(item.name(), "Món " + item.dishId()));
                    completeRecipeData = false;
                    continue;
                }
                String dish = text(food, "nameVi");
                var recipe = ingredients(food, json, visible ? warnings : new HashSet<>());
                if (recipe.isEmpty()) {
                    if (visible) warnings.add(dish);
                    completeRecipeData = false;
                }
                for (var ingredient : recipe) {
                    var multiplier = item.servingMultiplier().divide(ingredient.divisor(), MathContext.DECIMAL128);
                    lines.add(new Line(ingredient, item, dish, multiplier));
                }
            }
            var legacy = migrateLegacy(plan, lines, migrated);
            var current = new HashSet<String>();
            String prefix = plan.id() + ":buy2:";
            for (var line : lines) {
                var i = line.ingredient();
                var raw = i.amount();
                if (raw != null && raw.value().signum() == 0) continue;
                String unit = raw == null ? "" : raw.unit();
                BigDecimal amount = raw == null ? null : raw.value().multiply(line.item().servingMultiplier())
                        .divide(i.divisor(), MathContext.DECIMAL128);
                String description = amount == null ? description(i, line.multiplier(), 3) : null;
                String id = json.writeValueAsString(List.of(i.id(), i.basis(), unit));
                String value = amount == null ? json.writeValueAsString(description) : plain(amount);
                String key = prefix + fingerprint("[" + json.writeValueAsString(line.item().id()) + ","
                        + json.writeValueAsString(line.item().dishId()) + "," + json.writeValueAsString(id) + "," + value + "]");
                current.add(key);
                if (legacy.contains(i.id())) migrated.add(key);
                if (!includeCompleted && line.item().completed()) continue;
                if (raw == null) warnings.add(line.dish());
                estimated |= i.estimated();
                hasSource |= i.basis().equals("source") || i.basis().equals("image");
                if (stock.contains(i.pantryKey())) continue;
                keys.putIfAbsent(id, new RowKey(id, i.pantryKey(), i.name(), Section.of(i.group()), unit, i.basis()));
                rows.computeIfAbsent(id, unused -> new ArrayList<>()).add(new Part(key, plan.date(), line.dish(),
                        amount, description, migrated.contains(key), i.estimated()));
            }
            if (completeRecipeData) migrated.removeIf(key -> key.startsWith(prefix) && !current.contains(key));
        }

        var collator = Collator.getInstance(Locale.forLanguageTag("vi"));
        var sections = new EnumMap<Section, List<Row>>(Section.class);
        int done = 0;
        for (var row : keys.values()) {
            var parts = rows.get(row.id());
            boolean bought = parts.stream().allMatch(Part::bought);
            if (bought) done++;
            BigDecimal total = BigDecimal.ZERO, needed = BigDecimal.ZERO;
            for (var part : parts) {
                if (part.amount() == null) continue;
                total = total.add(part.amount());
                if (bought || !part.bought()) needed = needed.add(part.amount());
            }
            BigDecimal quantity = purchase(needed, row.unit(), row.section());
            sections.computeIfAbsent(row.section(), unused -> new ArrayList<>()).add(new Row(row.id(), row.pantryKey(),
                    row.name(), row.section(), row.unit(), row.basis(), parts, total, quantity,
                    quantity != null && quantity.compareTo(needed) != 0, bought));
        }
        var groups = new ArrayList<Group>();
        sections.forEach((section, list) -> {
            list.sort(Comparator.comparing(Row::name, collator));
            groups.add(new Group(section, section.label, list));
        });
        return new Summary(plans.stream().map(p -> new PlanRef(p.id(), p.date())).toList(), missing, groups,
                rows.size(), done, rows.size() - done, count, warnings, estimated, hasSource, migrated, checked, pantry);
    }

    private static String plain(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    private static String description(Ingredient ingredient, BigDecimal multiplier, int digits) {
        if (ingredient.text().isEmpty()) return "Chưa có định lượng";
        if (multiplier.compareTo(BigDecimal.ONE) == 0) return ingredient.text();
        var format = NumberFormat.getNumberInstance(Locale.forLanguageTag("vi"));
        format.setMaximumFractionDigits(digits);
        return ingredient.text() + " × " + format.format(multiplier);
    }

    // Old clients saved a whole-day check. Expand it into per-dish keys only on the next write.
    private Set<String> migrateLegacy(PersonalMealPlanResponseDTO plan, List<Line> lines, Set<String> checked) {
        var matched = new HashSet<String>();
        var sums = new HashMap<String, BigDecimal>();
        var details = new HashMap<String, List<String>>();
        for (var line : lines) {
            var i = line.ingredient();
            details.computeIfAbsent(i.id(), k -> new ArrayList<>());
            if (i.grams() != null && i.grams().signum() >= 0)
                sums.merge(i.id(), i.grams().multiply(line.multiplier()), BigDecimal::add);
            else details.get(i.id()).add(line.dish() + ": " + description(i, line.multiplier(), 2));
        }
        details.forEach((id, entries) -> {
            String old = plan.id() + ":" + id;
            String base = old + ":" + (sums.containsKey(id) ? plain(sums.get(id)) : "?");
            entries.sort(String::compareTo);
            String key = entries.isEmpty() ? base : base + ":" + json.writeValueAsString(entries);
            if (key.length() > 200) key = base + "@v" + plan.version();
            if (checked.remove(key)) matched.add(id);
            if (plan.version() == 1 && checked.remove(old)) matched.add(id);
        });
        return matched;
    }
}
