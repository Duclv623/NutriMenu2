# NutriMenu

## Applications

| Directory | Runtime | Default port | Responsibility |
|---|---|---|---|
| frontend | React / TypeScript / Vite | 5173 | Web UI |
| BackendNutriMenu/gateway | Java 21 / Spring Cloud Gateway | 8080 | JWT verification and HTTP routing |
| BackendNutriMenu/Userservice | Java 21 / Spring Boot | 8083 | JWT accounts, profiles and personal activity |
| BackendNutriMenu/foodcatalogservice | Java 21 / Spring Boot | 8081 | Catalog, recipe nutrition |
| BackendNutriMenu/mealoptimizerservice | Java 21 / Spring Boot / OR-Tools | 8082 | Plans and checked meal changes |
| ai-service | Python / FastAPI / ChromaDB | 8000 | Nutrition RAG and real meal-plan context |

No Eureka is required. Gateway does not run Python or store application state.

## Setup

Use Java 21, Maven (or included wrappers), Node 22.12+, Python 3.12, PostgreSQL and Redis. Gateway and User Service must share Redis. Run `docker compose -f BackendNutriMenu/compose.redis.yml up -d redis` from the repository root.
Create databases: menufood_users, diabetes_food_catalog_db,
diabetes_meal_optimizer_db, nutriguide.

For local Java services, copy `BackendNutriMenu/.env.example` to `BackendNutriMenu/.env` and set `DB_PASSWORD` to your PostgreSQL password. Start each service from its module directory.

User Service uses Flyway V1–V10. Clean the previous build before upgrading to remove stale V8 files from the classpath. The service checks the original V8 script against the installed history. V9 adds the stable type 2 confirmation, initially false. V10 brings both V8 histories to the same schema. Existing weight settings and email verification status are preserved. Pending registration codes from the database need to be requested again.
Catalog and Optimizer initialize their tables/defaults. Do not point the integrated
User Service at a database with the old, different V2 migration without a migration plan.

Open a terminal in each Java application directory and run:

```powershell
.\mvnw.cmd spring-boot:run
```

No startup/test PowerShell scripts are required. No gateway .env or Python packages
are required; override service addresses using environment variables if needed.

In frontend: `npm ci`, then `npm run dev`. Its .env.local settings are:

```dotenv
VITE_API_MODE=api
VITE_API_BASE_URL=/api
VITE_RAG_BASE_URL=/api/chatbot
VITE_RAG_ENABLED=true
```

For chatbot, create a Python environment, install ai-service/requirements.lock.txt,
copy ai-service/.env.example to ai-service/.env and configure POSTGRES_DSN (nutriguide),
provider keys and corpus storage. Keep MEAL_SERVICE_MODE=http,
GATEWAY_AUTH_URL=http://127.0.0.1:8083/api/internal/identity,
MEAL_API_BASE_URL=http://127.0.0.1:8080/api/internal/.
Start it with `python -m uvicorn rag_app.main:create_app --factory --host 127.0.0.1 --port 8000`
from ai-service/. GATEWAY_SERVICE_KEY is no longer required for JWT introspection.

Open http://127.0.0.1:5173. Use one hostname consistently for JWT document cookies.
Configure JWT_PRIVATE_KEY_PATH/JWT_PUBLIC_KEY_PATH for persistent signing keys;
development-generated JWTs expire when User Service restarts.

## Catalog search and publication

Open **Quản trị dinh dưỡng → Danh mục món ăn → Duyệt và hiển thị món ăn** to search shared dishes by name or code, change classification, and toggle availability. New shared dishes start as lookup-only. Personal recipes stay with their owner.

Food Catalog adds the nullable `dishes.catalog_use` column through its existing schema update on startup. After seeding, it imports `approved-dishes.json` only for rows without a classification. Existing classifications and team recipe activation settings survive restarts. A team recipe already in PostgreSQL requires an explicit data update to pick up later edits to the seed file.

- `reserve` hides a shared dish from the library. `lookup` lists it for browsing. `type2` admits a reviewed dish to the type 2 candidate filter, subject to the existing solver rules. Inactive dishes are excluded from search.
- `GET /api/foods/search` accepts `keyword`, `role`, `meal`, `gi`, `preference`, `compatible`, `sort`, zero-based `page`, and `size` (1–100). The response includes `content`, grouped `total`, and available `roles`. Matching ignores Vietnamese accents. Filters apply before grouping. The personal preference selects only recipes owned by the current user.
- Planning, comparisons and shopping can still use the complete collection from `GET /api/foods`. Historical lookups remain available by ID.
- To run the catalog integration tests, set `CATALOG_TEST_DB_URL` to an empty, disposable PostgreSQL JDBC database and provide `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`. Run `..\Userservice\mvnw.cmd test` from `BackendNutriMenu/foodcatalogservice`. The tests start the catalog seeders.

## Flow and limits

Frontend features call their own APIs through the gateway. Profile and activity go to User Service,
foods and favorites to Catalog, and plans and meal logs to Optimizer. Each service resolves the
authenticated account from the User Service JWT. Existing numeric account IDs, shopping and
check-in data remain in the V3 table. New plans store the source profile version in Optimizer.
Plans created on the earlier integration branch can still read their historical metadata from User Service.

Meal Planner creates a four-meal type 2 diabetes reference menu for one day by default or seven consecutive days. The planner, catalog and chat use the same authenticated `POST /api/meal-plans/generate` endpoint. User Service estimates daily energy from the confirmed adult profile using Harris–Benedict, activity level, weight goal and pace. The optimizer calculates nutrient targets and applies the meal template. Existing dates are protected from overwrite. A missing estimate, an infeasible day or a changed profile prevents the entire request from being saved.

Catalog startup imports the bundled NIN seed with `CATALOG_SEED_ENABLED=true` (the default). The library includes 1,023 source records and the general reference planner considers 950 after checking their nutrient values and assigning meal roles. The catalog shows the unit used for each serving. For 49 records, one catalog unit is one fifth of the pictured amount. The import scales energy and every available nutrient together. Unverified mass and missing nutrients display as unavailable. The source data can be rebuilt from the repository root with `python BackendNutriMenu/foodcatalogservice/scripts/build_nin_catalog.py`.

### Type 2 diabetes reference prototype

The library lists 235 NIN records and 133 team recipes (342 public dish names). The combined type 2 planner screens these records for complete serving data before applying account filters. An optional dish must appear on the first day. Both durations and checked swaps use the saved profile. Allergies and ingredient exclusions limit the pool to team recipes with ingredient lists. An unknown allergy or unmatched exclusion blocks generation.

V1 requires confirmed stable type 2 diabetes without other conditions, pregnancy or a special diet. Every candidate needs serving-level energy, glucid, protein, fat, fiber, sodium, cholesterol, GI and GL. The planner checks GI ≤ 50, daily GL ≤ 80, sodium < 2,400 mg, cholesterol < 300 mg and energy within 10% of the profile target. Missing values remain unknown. These prototype rules require clinical review.

For the optional GI audit, set `TEST_CANDIDATE_DIRECTORY` to a temporary output directory. Run `mvn -f BackendNutriMenu/pom.xml -pl foodcatalogservice test` and then `python BackendNutriMenu/foodcatalogservice/scripts/export_glycemic_audit.py <directory>/reviews.json --out <output-directory>`.

Before individual exclusions, 25 of the original 352 records and 16 [additional recipes](BackendNutriMenu/foodcatalogservice/scripts/asian_recipes.py) qualify. The 41 records cover 6 breakfasts, 7 starches, 8 protein dishes, 6 vegetable dishes and 14 snacks. Different portions of one dish can have separate IDs. All eight protein dishes use pulses or peanuts. Restrictions or energy needs may still make a plan infeasible. In that case the service returns HTTP 422 and saves no days.

The [source extract](BackendNutriMenu/foodcatalogservice/scripts/type2-source-extract.json) records USDA FoodData Central IDs, University of Sydney GI Search entries and study citations. [Evidence mappings](BackendNutriMenu/foodcatalogservice/scripts/type2_evidence.py) include the Vietnamese food composition table, Henry et al. and the original serving reviews. GI describes a comparable study sample. GL is estimated from that GI and available carbohydrate per serving, or recorded glucid where the NIN source lacks a separate available-carbohydrate estimate. No GI is assigned from an ingredient average or from a low carbohydrate count.

From `BackendNutriMenu/foodcatalogservice`, run `python scripts/build_nin_catalog.py` and `python scripts/build_team_recipes.py` to rebuild the two nutrition files. Run `Type2CatalogTest` to verify candidate groups, portions and exclusions. The PostgreSQL tests in `CatalogSearchTest` also verify repeat imports and protection of manually changed ingredient quantities.

The catalog assigns meals using [meal-assignments.json](BackendNutriMenu/foodcatalogservice/src/main/resources/catalog/meal-assignments.json). Breakfast uses one composite dish. Lunch and dinner use their assigned components. A single SNACK accounts for 10% of the daily energy target and each main meal for 30%. Only lunch and dinner may be combined in recipe assignments. Restart Catalog and Optimizer after changing these rules. Startup updates catalog assignments after imports and retains historical plan items.

The [portion reviews](BackendNutriMenu/foodcatalogservice/scripts/nin_portion_review.json) identify original fields, corrections, reported or estimated values, sources and serving-unit conversions. The [GI references](BackendNutriMenu/foodcatalogservice/scripts/nin_gi_references.json) identify the tested sample and matching limitations. The [allergen evidence](BackendNutriMenu/foodcatalogservice/scripts/nin_allergen_evidence.json) records positive findings from source titles and images.

The [recipe source review](BackendNutriMenu/foodcatalogservice/scripts/type2_recipe_source_review.json) contains 14 entries from [ADA Diabetes Food Hub](https://diabetesfoodhub.org/about-us) for review and synthetic solver testing. It records the ingredient quantities for the full recipe, the recipe yield, and nutrition for one published serving. For these cases, the per-meal constraint uses the published total carbohydrate, including fiber. The six staple and fruit entries link to comparable GI samples. For testing the GL objective, the estimate uses comparable GI multiplied by the difference between reported total carbohydrate and fiber, divided by 100. This estimate applies only to those individual entries.

Recipe ingredients can establish a documented match with a declared allergy. The file also records examples that contain egg, wheat, milk, shellfish or tree nuts. The review does not establish the exact products and their subingredients, handling, or kitchen cross-contact. Those details must be verified for the actual preparation before any of these recipes can be considered for a patient with a saved allergy. See the [FARE guidance on cross-contact](https://www.foodallergy.org/resources/avoiding-cross-contact).

The synthetic check produced four meals in all seven cases using 1,500 to 1,800 kcal targets and the supplied total-carbohydrate limits. It used 13 distinct entries and made no database writes. The existing NIN integration check passed separately with the saved-allergy guard enabled.

Catalog includes custom recipes and dish comparison. Shopping and history read per-account optimizer reports. The gateway restricts administration routes to JWTs with the ADMIN role.
Swap preview/apply uses Optimizer validation and signatures. Chat edits offer catalog
dishes and a checked before/after preview inline; the existing meal editor remains
available for custom selection. Ingredient questions can show live catalog matches
with details and an explicit replacement flow. Changes still require user confirmation.
Knowledge answers require configured provider keys and an indexed corpus.

See [gateway](BackendNutriMenu/gateway/README.md), [User Service](BackendNutriMenu/Userservice/README.md),
[chatbot](ai-service/README.md), [frontend API contract](frontend/API_CONTRACT.md).
