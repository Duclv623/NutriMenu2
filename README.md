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
Create databases: nutri3_users (or configure `DB_URL`), diabetes_food_catalog_db,
diabetes_meal_optimizer_db, nutriguide.

For local Java services, copy `BackendNutriMenu/.env.example` to `BackendNutriMenu/.env` and set `DB_PASSWORD` to your PostgreSQL password. Start each service from its module directory.

User Service uses Flyway through V12. Back up PostgreSQL, stop older service instances and run `.\mvnw.cmd clean package` in Userservice before upgrading. Flyway selects the original V8 and V9 scripts from the installed history. Both paths converge on two business tables, `accounts` and `users`. See the [upgrade notes](BackendNutriMenu/Userservice/README.md#nâng-cấp) for details on existing profiles and pending OTPs.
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

- `reserve` hides a shared dish from the library. `lookup` lists it for browsing. `estimate` makes a workbook recipe available for planning with estimated GI and GL. `type2` admits a reviewed dish to the type 2 candidate filter, subject to the existing solver rules. Inactive dishes are excluded from search.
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

New profiles use a capped percentage of TDEE. Existing profiles retain their fixed adjustment until the user opts in and saves. The [User Service guide](BackendNutriMenu/Userservice/README.md#công-thức-và-phiên-bản-hồ-sơ) describes the preview API, screening for weight gain, Flyway V11 and the 14/28-day weight review. The percentages are experimental and require clinical validation.

### Workbook catalog and meal planning

With `CATALOG_SEED_ENABLED=true` (the default), Food Catalog loads the [JSON catalog](BackendNutriMenu/foodcatalogservice/src/main/resources/catalog/food-catalog-vi-qa.json) built from `Nguyên liệu/ingredients.xlsx` and `Nguyên liệu/dishes.xlsx`. The current release has 554 ingredients and 690 recipes, with 115 recipes in each of six roles. Run `python BackendNutriMenu/foodcatalogservice/scripts/build_workbook_catalog.py` with `openpyxl` to regenerate the resources. Startup preserves existing codes and administrative decisions. Use an empty catalog database for a full replacement.

All 690 recipes use `estimate`. Their nutritional values, GI and GL are estimates, and allergen labels are unverified. Of these recipes, 508 meet the initial screen for GI from 0 through 55 and complete portion data. This includes three boiled egg recipes with explicit GI 0 and GL 0 in the workbook. The catalog displays these zeros as a convention and keeps missing GI values separate. In personal plans, breakfast includes one serving of a composite dish and may include half or one serving of a `SNACK` dish. Each scheduled snack uses a distinct dish from the same pool. The planner uses four meals at 1,200–1,800 kcal, five at 1,801–2,500 kcal, and six at 2,501–3,500 kcal. The [energy bands](BackendNutriMenu/mealoptimizerservice/README.md#điều-kiện-chung-khi-tạo-và-đổi) define the preferred macro and meal energy shares. Lunch and dinner use their assigned components. Account filters, meal constraints and recent choices can further reduce the pool.

V1 requires confirmed stable type 2 diabetes without other conditions, pregnancy or a special diet. Every candidate needs serving-level energy, Carbs, protein, fat, fiber, sodium, cholesterol, GI and GL. The planner checks GI ≤ 55 per dish, daily GL ≤ 80, sodium < 2,000 mg, cholesterol < 300 mg and energy within 3% of the profile target for new plans. Older plans retain their saved energy policy. Missing values remain unknown. These prototype rules require clinical review.

An unknown allergy, unmatched ingredient exclusion or infeasible day blocks the request. The solver returns HTTP 422 and saves no days. The [catalog guide](BackendNutriMenu/foodcatalogservice/README.md) explains the import and integration checks.

### Historical reference data

For the optional GI audit, set `TEST_CANDIDATE_DIRECTORY` to a temporary output directory. Run `mvn -f BackendNutriMenu/pom.xml -pl foodcatalogservice test` and then `python BackendNutriMenu/foodcatalogservice/scripts/export_glycemic_audit.py <directory>/reviews.json --out <output-directory>`.

The published-reference datasets and cooking guides now serve as test fixtures under `foodcatalogservice/src/test/resources`. The application loads only the workbook catalog. The following evidence notes describe the historical fixtures.

The [source extract](BackendNutriMenu/foodcatalogservice/scripts/type2-source-extract.json) records USDA FoodData Central IDs, University of Sydney GI Search entries and study citations. [Evidence mappings](BackendNutriMenu/foodcatalogservice/scripts/type2_evidence.py) include the Vietnamese food composition table, Henry et al. and the original serving reviews. GI describes a comparable study sample. GL is estimated from that GI and available carbohydrate per serving, or recorded Carbs where the NIN source lacks a separate available-carbohydrate estimate. No GI is assigned from an ingredient average or from a low carbohydrate count.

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
