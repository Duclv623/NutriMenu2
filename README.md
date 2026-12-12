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

Use Java 21, Maven (or included wrappers), Node 22.12+, Python 3.12 and PostgreSQL.
Create databases: menufood_users, diabetes_food_catalog_db,
diabetes_meal_optimizer_db, nutriguide.

For local Java services, copy `BackendNutriMenu/.env.example` to `BackendNutriMenu/.env` and set `DB_PASSWORD` to your PostgreSQL password. Start each service from its module directory.

User Service uses Flyway V1–V8. V3 adds workspace account IDs and UI state. V8 adds the weight management pace and defaults existing profiles to `MODERATE`.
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

## Flow and limits

Frontend features call their own APIs through the gateway. Profile and activity go to User Service,
foods and favorites to Catalog, and plans and meal logs to Optimizer. Each service resolves the
authenticated account from the User Service JWT. Existing numeric account IDs, shopping and
check-in data remain in the V3 table. New plans store the source profile version in Optimizer.
Plans created on the earlier integration branch can still read their historical metadata from User Service.

Meal Planner creates a four-meal type 2 diabetes reference menu for one day by default or seven consecutive days. The planner, catalog and chat use the same authenticated `POST /api/meal-plans/generate` endpoint. User Service estimates daily energy from the confirmed adult profile using Harris–Benedict, activity level, weight goal and pace. The optimizer calculates nutrient targets and applies the meal template. Existing dates are protected from overwrite. A missing estimate, an infeasible day or a changed profile prevents the entire request from being saved.

Catalog startup imports the bundled NIN seed with `CATALOG_SEED_ENABLED=true` (the default). The library includes 1,023 source records and the general reference planner considers 950 after checking their nutrient values and assigning meal roles. The catalog shows the unit used for each serving. For 49 records, one catalog unit is one fifth of the pictured amount. The import scales energy and every available nutrient together. Unverified mass and missing nutrients display as unavailable. The reference planner rotates candidates by date. The source data can be rebuilt from the repository root with `python BackendNutriMenu/foodcatalogservice/scripts/build_nin_catalog.py`.

### Type 2 diabetes reference prototype

The library lists 235 NIN records and 117 team recipes (326 public dish names). The combined type 2 planner screens these records for GI and carbohydrate data before applying account filters. An optional dish must appear on the first day. Both durations and checked swaps use the saved profile. Allergies and ingredient exclusions limit the pool to team recipes with ingredient lists. An unknown allergy or unmatched exclusion blocks generation.

The meal constraints use the selected portions. For a comparable published GI, the planner checks the GI limit and estimates screening GL from the sample GI and the dish’s carbohydrate. When GI is unavailable, the combined planner reserves the full carbohydrate amount in the meal and daily screening budgets and leaves the dish’s GL unknown. A composite can be served with a side, and fruit or dairy can accompany a main meal.

The [portion reviews](BackendNutriMenu/foodcatalogservice/scripts/nin_portion_review.json) identify original fields, corrections, reported or estimated values, sources and serving-unit conversions. The [GI references](BackendNutriMenu/foodcatalogservice/scripts/nin_gi_references.json) identify the tested sample and matching limitations. The [allergen evidence](BackendNutriMenu/foodcatalogservice/scripts/nin_allergen_evidence.json) records positive findings from source titles and images.

The [recipe source review](BackendNutriMenu/foodcatalogservice/scripts/type2_recipe_source_review.json) contains 14 entries from [ADA Diabetes Food Hub](https://diabetesfoodhub.org/about-us) for review and synthetic solver testing. It records the ingredient quantities for the full recipe, the recipe yield, and nutrition for one published serving. For these cases, the per-meal constraint uses the published total carbohydrate, including fiber. The six staple and fruit entries link to comparable GI samples. For testing the GL objective, the estimate uses comparable GI multiplied by the difference between reported total carbohydrate and fiber, divided by 100. This estimate applies only to those individual entries.

Recipe ingredients can establish a documented match with a declared allergy. The file also records examples that contain egg, wheat, milk, shellfish or tree nuts. The review does not establish the exact products and their subingredients, handling, or kitchen cross-contact. Those details must be verified for the actual preparation before any of these recipes can be considered for a patient with a saved allergy. See the [FARE guidance on cross-contact](https://www.foodallergy.org/resources/avoiding-cross-contact).

The synthetic check produced four meals in all seven cases using 1,500 to 1,800 kcal targets and the supplied total-carbohydrate limits. It used 13 distinct entries and made no database writes. The existing NIN integration check passed separately with the saved-allergy guard enabled.

Catalog includes custom recipes and dish comparison. Shopping and history read per-account optimizer reports. The gateway restricts administration routes to JWTs with the ADMIN role.
Swap preview/apply uses Optimizer validation and signatures. Chat edits open the frontend
meal editor; direct autonomous chat swaps are not enabled without full policy evidence.
Knowledge answers require configured provider keys and an indexed corpus.

See [gateway](BackendNutriMenu/gateway/README.md), [User Service](BackendNutriMenu/Userservice/README.md),
[chatbot](ai-service/README.md), [frontend API contract](frontend/API_CONTRACT.md).
