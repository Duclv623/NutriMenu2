package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient.DietaryProfile;
import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.dto.response.DishDetailResponse;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.entity.enums.MedicalTag;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import com.example.foodcatalogservice.exception.ResourceNotFoundException;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogSearch {
    private final NamedParameterJdbcTemplate jdbc;
    private final DishRepository dishes;
    private final FoodCatalogService catalog;
    private final CatalogSelection selection;
    private final CatalogAllergens allergens;
    private final CatalogGlycemia glycemia;

    public record Filters(String keyword, String role, String meal, String gi, String preference,
                          String sort, int page, int size) {}
    public record Results(List<DishDetailResponse> content, long total, List<String> roles) {}
    public record AdminRow(Long id, String nameVi, String code, String catalogUse,
                           boolean active, boolean eligibleForType2, boolean supportsEstimates, boolean recipeLocked) {}
    public record AdminPage(List<AdminRow> content, long total) {}

    private static final Set<String> USES = Set.of("lookup", "type2", "estimate", "reserve");
    public static final Map<String, String> ALLERGENS = Map.of("Cá", "ALLERGEN_FISH", "Hải sản", "ALLERGEN_SEAFOOD",
            "Trứng", "ALLERGEN_EGG", "Sữa", "ALLERGEN_DAIRY", "Đậu nành", "ALLERGEN_SOY",
            "Hạt", "ALLERGEN_NUT", "Đậu phộng", "ALLERGEN_PEANUT", "Lúa mì", "ALLERGEN_WHEAT");
    private static final String VISIBLE = """
            d.is_active AND ((d.created_by_user_id IS NULL AND d.catalog_use IN ('type2','lookup','estimate'))
                OR (d.created_by_user_id = :owner AND d.catalog_use = 'personal'))
            """;
    private static BusinessRuleException invalid(String reason) {
        return new BusinessRuleException(HttpStatus.BAD_REQUEST, reason);
    }

    private static Map<String,Object> params(String keyword, int page, int size) {
        if (page < 0 || size < 1 || size > 100 || keyword.length() > 200)
            throw invalid("Trang, kích thước trang hoặc từ khóa không hợp lệ.");
        Map<String,Object> args = new HashMap<>();
        args.put("keyword", VietnameseTextUtils.removeAccents(keyword));
        args.put("size", size);
        args.put("offset", (long) page * size);
        return args;
    }

    public Results search(long owner, Filters filter, DietaryProfile profile) {
        var args = params(filter.keyword(), filter.page(), filter.size());
        args.put("owner", owner);
        var roles = jdbc.queryForList("SELECT DISTINCT dish_role FROM dishes d WHERE " + VISIBLE
                + " ORDER BY dish_role", args, String.class);
        var where = new StringBuilder(VISIBLE).append(" AND strpos(d.name_normalized, :keyword) > 0");
        if (!filter.role().equals("all")) {
            args.put("role", filter.role());
            where.append(" AND d.dish_role = :role");
        }
        if (!filter.meal().equals("all")) {
            try {
                args.put("slot", MealSlot.fromValue(filter.meal().toUpperCase(Locale.ROOT)).name());
            } catch (IllegalArgumentException ex) {
                throw invalid("Bữa ăn không hợp lệ.");
            }
            where.append(" AND EXISTS (SELECT 1 FROM dish_meal_slots s WHERE s.dish_id=d.id AND s.meal_slot = :slot)");
        }
        if ("personal".equals(filter.preference())) {
            where.append(" AND d.created_by_user_id = :owner AND d.catalog_use = 'personal'");
        } else if (!filter.preference().equals("all")) {
            if (!Set.of("favorite","dislike").contains(filter.preference())) throw invalid("Sở thích không hợp lệ.");
            args.put("pref", filter.preference().toUpperCase(Locale.ROOT));
            where.append("""
                     AND d.created_by_user_id IS NULL
                     AND EXISTS (SELECT 1 FROM user_food_preferences p WHERE p.dish_id=d.id
                                 AND p.user_id=:owner AND p.preference_type=:pref)
                    """);
        }
        if (profile != null) restrict(where, args, profile);
        if (!"all".equals(filter.gi())) {
            if (!Set.of("LOW", "MEDIUM", "HIGH", "NONE", "NA").contains(filter.gi()))
                throw invalid("Mức GI không hợp lệ.");
            var possible = jdbc.queryForList("SELECT d.id FROM dishes d WHERE " + where, args, Long.class);
            var matching = dishes.findAllById(possible).stream()
                    .filter(d -> filter.gi().equals(glycemia.level(d))).map(Dish::getId).toList();
            if (matching.isEmpty()) return new Results(List.of(), 0L, roles);
            args.put("giIds", matching);
            where.append(" AND d.id IN (:giIds)");
        }
        String order = switch (filter.sort()) {
            case "energyKcal" -> "energy ASC NULLS LAST, normalized, code, id";
            case "energyKcalDesc" -> "energy DESC NULLS LAST, normalized, code, id";
            case "name" -> "normalized, name_vi, code, id";
            default -> throw invalid("Kiểu sắp xếp không hợp lệ.");
        };
        // Filter variants before grouping. Personal recipes always remain separate.
        String query = """
                WITH filtered AS (
                    SELECT d.id, d.code, d.name_vi, d.name_normalized AS normalized,
                           CASE WHEN d.created_by_user_id IS NULL THEN 'name:' || lower(regexp_replace(trim(d.name_vi),'[[:space:]]+',' ','g'))
                                ELSE 'id:' || d.id END AS family,
                           CASE WHEN d.nutrition_basis='NIN_SOURCE_PORTION' AND strpos(d.nutrition_quality_json, '"energyKcal"') > 0
                                THEN NULL ELSE d.calories_kcal END AS energy
                    FROM dishes d WHERE %s
                ), grouped AS (
                    SELECT DISTINCT ON (family) * FROM filtered ORDER BY family, %s
                )
                """.formatted(where, order);
        long total = jdbc.queryForObject(query + "SELECT count(*) FROM grouped", args, Long.class);
        var ids = jdbc.queryForList(query + "SELECT id FROM grouped ORDER BY " + order
                + " LIMIT :size OFFSET :offset", args, Long.class);
        return new Results(ordered(ids).stream().map(catalog::libraryDetail).toList(), total, roles);
    }

    private List<Dish> ordered(List<Long> ids) {
        var byId = dishes.findAllById(ids).stream().collect(Collectors.toMap(Dish::getId, d -> d));
        return ids.stream().map(byId::get).filter(Objects::nonNull).toList();
    }

    private void restrict(StringBuilder where, Map<String,Object> args, DietaryProfile profile) {
        if (profile.allergies().isEmpty() && profile.excludedFoods().isEmpty()) return;
        Set<MedicalTag> tags = EnumSet.noneOf(MedicalTag.class);
        for (String name : profile.allergies()) {
            String tag = ALLERGENS.getOrDefault(name, name);
            if (!ALLERGENS.containsValue(tag)) {
                where.append(" AND false");
                return;
            }
            tags.add(MedicalTag.valueOf(tag));
        }
        var exclusions = profile.excludedFoods().stream().map(FoodExclusion::new).toList();
        if (!exclusions.isEmpty()) {
            where.append("""
                     AND EXISTS (SELECT 1 FROM dish_ingredients i WHERE i.dish_id=d.id)
                     AND COALESCE(jsonb_array_length(CAST(d.nutrition_quality_json AS jsonb)->'blockingOcrUncertainties'),0)=0
                     AND COALESCE(jsonb_array_length(CAST(d.nutrition_quality_json AS jsonb)->'nonQuantifiedSourceAnnotations'),0)=0
                    """);
        }
        // Screen each variant before grouping names, counting and paging.
        var ids = jdbc.queryForList("SELECT d.id FROM dishes d WHERE " + where, args, Long.class);
        var eligible = dishes.findAllById(ids).stream()
                .filter(d -> tags.isEmpty() || allergens.screen(d).allows(tags))
                .filter(d -> exclusions.stream().noneMatch(rule -> rule.matches(d)))
                .map(Dish::getId).toList();
        if (eligible.isEmpty()) where.append(" AND false");
        else {
            args.put("eligible", eligible);
            where.append(" AND d.id IN (:eligible)");
        }
    }

    public record PlanningExclusions(Set<Long> dishIds, Set<String> unmatched) {}

    public PlanningExclusions planningExclusions(Set<String> entries) {
        var recipes = dishes.findPlanningRecipes();
        Set<Long> ids = new LinkedHashSet<>();
        Set<String> unmatched = new LinkedHashSet<>();
        for (String entry : entries) {
            var rule = new FoodExclusion(entry);
            boolean matched = false;
            for (Dish dish : recipes) {
                if (rule.matches(dish)) {
                    ids.add(dish.getId());
                    matched = true;
                }
            }
            if (!matched) unmatched.add(entry);
        }
        recipes.stream().filter(d -> d.getIngredients().isEmpty()).map(Dish::getId).forEach(ids::add);
        return new PlanningExclusions(ids, unmatched);
    }

    public AdminPage admin(String keyword, String usage, int page, int size) {
        var args = params(keyword, page, size);
        String from = """
                 FROM dishes d WHERE d.created_by_user_id IS NULL
                 AND (strpos(d.name_normalized,:keyword)>0 OR strpos(lower(d.code),:keyword)>0)
                """;
        if (!usage.equals("all")) {
            if (!USES.contains(usage)) throw invalid("Phân loại không hợp lệ.");
            args.put("usage", usage);
            from += " AND d.catalog_use=:usage";
        }
        long total = jdbc.queryForObject("SELECT count(*) " + from, args, Long.class);
        var ids = jdbc.queryForList("SELECT d.id " + from + " ORDER BY d.name_normalized,d.id LIMIT :size OFFSET :offset", args, Long.class);
        return new AdminPage(ordered(ids).stream().map(this::adminRow).toList(), total);
    }

    private AdminRow adminRow(Dish dish) {
        return new AdminRow(dish.getId(), dish.getNameVi(), dish.getCode(), selection.catalogUse(dish),
                Boolean.TRUE.equals(dish.getIsActive()), catalog.eligibleForType2(dish), dish.isCatalogRecipe(),
                dish.isRecipeLocked());
    }

    @Transactional
    public AdminRow classify(long id, String usage) {
        if (usage == null || !USES.contains(usage)) throw invalid("Phân loại không hợp lệ.");
        var dish = dishes.findById(id).filter(d -> d.getCreatedByUserId() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy món chung."));
        if ("type2".equals(usage) && !catalog.eligibleForType2(dish))
            throw invalid("Món chưa đủ dữ liệu để duyệt cho thực đơn típ 2.");
        if ("estimate".equals(usage) && !dish.isCatalogRecipe())
            throw invalid("Chỉ áp dụng nhãn ước tính cho món có định lượng từ danh mục nguyên liệu.");
        dish.setCatalogUse(usage);
        return adminRow(dish);
    }
}
