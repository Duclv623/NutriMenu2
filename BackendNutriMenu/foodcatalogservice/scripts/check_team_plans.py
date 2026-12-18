"""Exercise packaged services and two private test databases on localhost. Requires psycopg and requests."""

import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import uuid
from collections import Counter
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import psycopg
import requests
from psycopg import sql

BACKEND = Path(__file__).resolve().parents[2]
CONFIG = (
    dict(
        line.split("=", 1)
        for line in (BACKEND / ".env").read_text("utf-8-sig").splitlines()
        if "=" in line and not line.startswith("#")
    )
    if (BACKEND / ".env").exists()
    else {}
)
PROFILES = [[], ["Cá"], ["Đậu phộng"], ["Sữa"], ["Cá", "Đậu phộng", "Sữa"]]
PROFILE_SETTINGS = {}
TAGS = [
    [],
    ["ALLERGEN_FISH"],
    ["ALLERGEN_PEANUT"],
    ["ALLERGEN_DAIRY"],
    ["ALLERGEN_FISH", "ALLERGEN_PEANUT", "ALLERGEN_DAIRY"],
]


def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Account(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        index = int(self.headers.get("Authorization", "Bearer 0").split()[-1])
        body = json.dumps(
            {
                "serviceUserId": 1000 + index,
                "profile": {
                    "age": 45,
                    "gender": "female",
                    "height": 160,
                    "weight": 55,
                    "activityLevel": "light",
                    "goal": "maintain",
                    "weightEnergy": {"targetKcal": 1600},
                    "confirmed": True,
                    "stableType2Only": True,
                    "version": 1,
                    "allergies": PROFILES[index],
                    "excludedFoods": [],
                    "pregnant": False,
                    "specialDiet": False,
                    **PROFILE_SETTINGS.get(index, {}),
                },
                "previousPlans": {},
            }
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def legacy_slot_check(db, table, prepare):
    # Recreate the former PostgreSQL enum constraint in the private test databases.
    constraint = sql.Identifier(table + "_meal_slot_check")
    name = sql.Identifier(table)
    db.execute(sql.SQL("ALTER TABLE {} DROP CONSTRAINT {}").format(name, constraint))
    db.execute(prepare)
    db.execute(sql.SQL("""ALTER TABLE {} ADD CONSTRAINT {} CHECK (meal_slot IN
        ('BREAKFAST','LUNCH','DINNER','MORNING_SNACK','AFTERNOON_SNACK'))""").format(name, constraint))


def legacy_optimizer_data(db):
    legacy_slot_check(db, "meal_slot_templates", """
        UPDATE meal_slot_templates SET meal_slot='AFTERNOON_SNACK', calorie_ratio_pct=5 WHERE meal_slot='SNACK';
        INSERT INTO meal_slot_templates (template_code,meal_slot,calorie_ratio_pct,min_net_carb_g,max_net_carb_g,
            max_gl,allow_composite_dish,req_main_starch,req_protein_dish,req_veggie_dish,req_soup,req_snack)
        VALUES ('STANDARD_4_MEALS','MORNING_SNACK',5,8,25,8,false,0,0,0,0,1)""")
    legacy_slot_check(db, "meal_plan_items", """
        INSERT INTO meal_plans (user_id,plan_date,target_calories_kcal,target_net_carb_g,target_protein_g,
            target_fat_g,actual_calories_kcal,actual_net_carb_g,actual_protein_g,actual_fat_g,solver_status)
        VALUES (1000,'2020-01-01',1600,220,70,49,160,20,10,4,'FEASIBLE');
        INSERT INTO meal_plan_items (meal_plan_id,meal_slot,dish_id,dish_code,dish_name_vi,dish_role,ingredient_group,
            serving_scaled_x2,snapshot_calories_kcal,snapshot_net_carb_g,snapshot_protein_g,
            snapshot_fat_g,status,is_locked)
        SELECT id,slot,dish,slot,slot,'SNACK','FRUIT',1,80,10,5,2,state,false
        FROM meal_plans CROSS JOIN (VALUES ('MORNING_SNACK',17,'COMPLETED'),
                                           ('AFTERNOON_SNACK',18,'PLANNED')) AS old(slot,dish,state)""")


def check_derived_columns(db, table, columns, *, recreate=False):
    # Exercise both a fresh installation and a restart with the former NOT NULL columns.
    present = db.execute("""
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = %s AND column_name = ANY(%s)
        """, (table, list(columns))).fetchall()
    assert not present, present
    if recreate:
        for name, expression in columns.items():
            data_type = sql.SQL("bigint" if table == "dishes" else "numeric(4,2)")
            db.execute(sql.SQL("ALTER TABLE {} ADD COLUMN {} {}").format(
                sql.Identifier(table), sql.Identifier(name), data_type))
            db.execute(sql.SQL("UPDATE {} SET {} = {}").format(
                sql.Identifier(table), sql.Identifier(name), expression))
            if name in {"calories_scaled_x10", "net_carb_scaled_x10", "protein_scaled_x10",
                        "fat_scaled_x10", "serving_multiplier"}:
                db.execute(sql.SQL("ALTER TABLE {} ALTER COLUMN {} SET NOT NULL").format(
                    sql.Identifier(table), sql.Identifier(name)))


def check_inconsistent_portion(db):
    migration = BACKEND / "mealoptimizerservice/src/main/resources/db/retire-serving-multiplier.sql"
    try:
        with db.transaction(force_rollback=True):
            db.execute("UPDATE meal_plan_items SET serving_multiplier=1 WHERE serving_scaled_x2=1")
            db.execute(migration.read_text("utf-8"))
    except psycopg.errors.RaiseException as error:
        assert "inconsistent serving multipliers" in str(error), error
    else:
        raise AssertionError("Migration accepted conflicting historical portions")
    print("PASS migration rejected conflicting historical portions", flush=True)


def check_snacks(ports):
    catalog = f"http://127.0.0.1:{ports[0]}"
    service = f"http://127.0.0.1:{ports[1]}"
    for name in ("snack", "SNACK", "MORNING_SNACK", "AFTERNOON_SNACK"):
        result = requests.get(catalog + "/api/foods/search", params={"meal": name},
                              headers={"Authorization": "Bearer 0"}, timeout=15)
        result.raise_for_status()
        dishes = result.json()["content"]
        assert dishes and all("SNACK" in d["mealSlots"] for d in dishes)
    templates = requests.get(service + "/api/v1/admin/optimizer/meal-templates", timeout=10).json()
    assert len(templates) == 4 and {t["mealSlot"]: t["calorieRatioPct"] for t in templates} == {
        "BREAKFAST": 30, "LUNCH": 30, "SNACK": 10, "DINNER": 30}
    history = requests.get(service + "/api/meal-plans", headers={"Authorization": "Bearer 0"}, timeout=15).json()
    old = next(p for p in history if p["date"] == "2020-01-01")
    assert len(old["items"]) == 2
    assert all(i["servingMultiplier"] == 0.5 for i in old["items"])
    assert {(i["meal"], i["dishId"], i["completed"], i["nutrition"]["energyKcal"]) for i in old["items"]} == {
        ("snack", "17", True, 80), ("snack", "18", False, 80)}
    print("PASS single snack, old aliases, templates and historical items", flush=True)


def run():
    admin = {
        "host": "127.0.0.1",
        "port": 5432,
        "connect_timeout": 8,
        "user": CONFIG.get("DB_USERNAME", "postgres"),
        "password": CONFIG.get("DB_PASSWORD", os.getenv("PGPASSWORD", "")),
    }
    prefix = "nhom_check_" + uuid.uuid4().hex[:12]
    databases = []
    processes = []
    logs = Path(tempfile.mkdtemp(prefix="nhom-check-"))
    print("Logs", logs, flush=True)
    server = ThreadingHTTPServer(("127.0.0.1", 0), Account)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    ports = [port(), port()]

    def start(index):
        service = ["foodcatalogservice", "mealoptimizerservice"][index]
        (jar,) = list((BACKEND / service / "target").glob("*SNAPSHOT.jar"))
        java = (
            Path(os.environ["JAVA_HOME"])
            / "bin"
            / ("java.exe" if os.name == "nt" else "java")
        )
        log = (logs / (service + ".log")).open("ab")
        env = dict(
            os.environ,
            SPRING_DATASOURCE_USERNAME=admin["user"],
            SPRING_DATASOURCE_PASSWORD=admin["password"],
        )
        proc = subprocess.Popen(
            [
                str(java),
                "-jar",
                str(jar),
                "--server.address=127.0.0.1",
                "--server.port=" + str(ports[index]),
                "--spring.datasource.url=jdbc:postgresql://127.0.0.1:5432/"
                + databases[index],
                "--app.services.user-url=http://127.0.0.1:" + str(server.server_port),
                "--app.services.food-catalog-url=http://127.0.0.1:" + str(ports[0]),
            ],
            cwd=BACKEND / service,
            env=env,
            stdout=log,
            stderr=log,
        )
        log.close()
        processes.append(proc)
        return proc

    def post(url, body, idx=0):
        r = requests.post(
            url, json=body, headers={"Authorization": "Bearer " + str(idx)}, timeout=90
        )
        if not r.ok:
            raise AssertionError((r.status_code, r.text[:800], body))
        return r.json()

    try:
        with psycopg.connect(**admin, dbname="postgres", autocommit=True) as db:
            for suffix in ("food", "meal"):
                name = prefix + "_" + suffix
                db.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
                databases.append(name)
        for index in (0, 1):
            start(index)

        def ready(index):
            for _ in range(120):
                if processes[index].poll() is not None:
                    raise RuntimeError("Service exited; see " + str(logs))
                try:
                    r = requests.get(
                        f"http://127.0.0.1:{ports[index]}/actuator/health", timeout=1
                    )
                    if r.status_code in (200, 404):
                        if index == 1:
                            return
                        with psycopg.connect(
                            **admin, dbname=databases[0], autocommit=True
                        ) as db:
                            total, estimates = db.execute("""
                                select count(*), count(*) filter(where catalog_use='estimate')
                                from dishes""").fetchone()
                            if total == estimates == 690:
                                return
                except (requests.RequestException, psycopg.Error):
                    pass
                time.sleep(1)
            raise TimeoutError(str(logs))

        ready(0)
        ready(1)
        with psycopg.connect(**admin, dbname=databases[0], autocommit=True) as db:
            identities = dict(db.execute("select id,code from dishes").fetchall())
            source = json.loads((BACKEND / "foodcatalogservice/src/main/resources/catalog/food-catalog-vi-qa.json")
                                .read_text("utf8"))
            authored = {row["code"]: row for row in source["dishes"]}
            assert set(identities.values()) == set(authored)
            for code, gi, gl, quality in db.execute("select code, estimated_gi, glycemic_load, nutrition_quality_json from dishes"):
                recipe = authored[code]
                assert gi == Decimal(str(recipe["estimatedGi"])) and gl == Decimal(str(recipe["glycemicLoad"])), code
                assert json.loads(quality) == json.loads(recipe["nutritionQualityJson"]), code
            def counts():
                return db.execute("""select (select count(*) from ingredients),
                    (select count(*) from dish_ingredients),
                    (select count(*) from ingredient_allergens)""").fetchone()
            before = counts()
            # The importer preserves previously saved rows. Wait for classification on restart
            # by marking a single test record as unclassified in the disposable database.
            db.execute("UPDATE dishes SET catalog_use=NULL WHERE id=%s", (next(iter(identities)),))
            for proc in processes:
                proc.terminate()
                proc.wait(timeout=20)
            snack_ids = db.execute("SELECT dish_id FROM dish_meal_slots WHERE meal_slot='SNACK' ORDER BY dish_id").fetchall()
            assert snack_ids
            legacy_slot_check(db, "dish_meal_slots", """
                UPDATE dish_meal_slots SET meal_slot='MORNING_SNACK' WHERE meal_slot='SNACK';
                INSERT INTO dish_meal_slots (dish_id,meal_slot)
                SELECT dish_id,'AFTERNOON_SNACK' FROM dish_meal_slots WHERE meal_slot='MORNING_SNACK'""")
            scaled = {
                name + "_scaled_x10": sql.SQL("round({} * 10)").format(sql.Identifier(source_name))
                for name, source_name in (
                    ("calories", "calories_kcal"), ("net_carb", "net_carb_g"), ("fiber", "fiber_g"),
                    ("protein", "protein_g"), ("fat", "fat_g"), ("gl", "glycemic_load"),
                    ("sodium", "sodium_mg"), ("cholesterol", "cholesterol_mg"),
                )
            }
            portions = {"serving_multiplier": sql.SQL("serving_scaled_x2 / 2.0")}
            check_derived_columns(db, "dishes", scaled, recreate=True)
            before_upgrade = {
                row[0]: row[1:] for row in db.execute(sql.SQL("SELECT id, {} FROM dishes").format(
                    sql.SQL(", ").join(map(sql.Identifier, scaled))))
            }
            with psycopg.connect(**admin, dbname=databases[1]) as meal_db:
                legacy_optimizer_data(meal_db)
                check_derived_columns(meal_db, "meal_plan_items", portions, recreate=True)
                check_inconsistent_portion(meal_db)
            processes[0] = start(0)
            processes[1] = start(1)
            ready(0)
            ready(1)
            assert db.execute("SELECT dish_id FROM dish_meal_slots WHERE meal_slot='SNACK' ORDER BY dish_id").fetchall() == snack_ids
            check_derived_columns(db, "dishes", scaled)
            with psycopg.connect(**admin, dbname=databases[1]) as meal_db:
                check_derived_columns(meal_db, "meal_plan_items", portions)
            check_snacks(ports)
            after = counts()
            assert before == after, (before, after)
            assert (
                dict(
                    db.execute(
                        "select id,code from dishes"
                    ).fetchall()
                )
                == identities
            )
        url = f"http://127.0.0.1:{ports[0]}/api/v1/internal/dishes/candidates"
        q = {
            "userId": 1000,
            "generalReference": True,
            "type2Reference": True,
            "excludedMedicalTags": [],
        }
        nin = post(url, q)
        team = post(url, dict(q, teamRecipe=True))
        general = post(url, dict(q, type2Reference=False))
        assert not any(row["dishId"] in identities for row in nin + general)
        assert not nin and not general
        assert len(team) == len({row["code"] for row in team}) == 508
        assert {row["code"] for row in team if row["referenceGi"] == 0} == {
            "NM_PR_026", "NM_PR_028", "NM_PR_029"
        }
        solver_fields = ("caloriesX10", "netCarbX10", "fiberX10", "proteinX10", "fatX10", "glX10",
                         "sodiumX10", "cholesterolX10")
        for candidate in team:
            values = tuple(candidate[key] for key in solver_fields)
            assert values == before_upgrade[candidate["dishId"]], candidate["code"]
        print("PASS all eight scaled nutrients match the legacy columns for", len(team), "candidates", flush=True)
        for tag in sorted(set().union(*(p["allergenTags"] for p in source["ingredients"]))):
            listed = post(url, dict(q, teamRecipe=True, excludedMedicalTags=[tag]))
            expected = {row["code"] for row in team if tag not in authored[row["code"]]["medicalTags"]}
            assert {row["code"] for row in listed} == expected
        check_profile_plans(post, ports, q, nin, team)
    finally:
        for proc in processes:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=30)
        server.shutdown()
        server.server_close()
        if databases:
            with psycopg.connect(**admin, dbname="postgres", autocommit=True) as db:
                for name in databases:
                    db.execute(
                        sql.SQL("DROP DATABASE {} WITH (FORCE)").format(
                            sql.Identifier(name)
                        )
                    )


def check_profile_plans(post, ports, query, nin, team):
    catalog = f"http://127.0.0.1:{ports[0]}"
    service = f"http://127.0.0.1:{ports[1]}"
    api = service + "/api/meal-plans/generate"
    approved = json.loads((BACKEND / "foodcatalogservice/src/main/resources/catalog/approved-dishes.json").read_text("utf8"))
    headers = {"Authorization": "Bearer 0"}
    response = requests.get(catalog + "/api/foods", headers=headers, timeout=30)
    response.raise_for_status()
    library = response.json()
    for usage in ("type2", "lookup", "estimate"):
        assert {row["code"] for row in library if row["catalogUse"] == usage} == set(approved[usage])
    eligible = {row["code"] for row in library if row.get("type2PlanEligible")}
    assert {row["code"] for row in nin + team} == eligible
    for row in nin + team:
        assert 0 <= row["referenceGi"] <= 55
        if row["referenceGi"] == 0:
            assert row["referenceGlX100"] == 0
        assert row["energyX100"] > 0
        for key in ("sourceCarbsX100", "referenceGlX100", "proteinX10", "fatX10",
                    "fiberX10", "sodiumX100", "cholesterolX100"):
            assert row[key] >= 0
        assert not any(row[name] for name in ("sodiumUnavailable", "cholesterolUnavailable", "fiberUnavailable"))
    print("PASS library and solver", len(approved["estimate"]), "listed,", len(eligible), "eligible", flush=True)
    body = {"date": "2032-06-01", "profileVersion": 1}
    for extra in ({"days": 3}, {"target": 1400}, {"targetProteinG": 95}, {"planningMode": "GENERAL_REFERENCE"}):
        r = requests.post(api, json={**body, **extra}, headers=headers, timeout=10)
        assert r.status_code == 400, r.text
    for path in ("/api/v1/users/me/meal-plans/generate-daily", "/api/v1/users/me/meal-plans/generate-weekly",
                 "/api/v1/users/me/meal-plans/generate-from-profile",
                 "/api/meal-plans/tools/users/me/meal-plans/generate-weekly"):
        r = requests.post(service + path, json=body, headers=headers, timeout=10)
        assert r.status_code in (404, 405), (path, r.status_code, r.text)
    for flags in ({"stableType2Only": False}, {"pregnant": True}, {"specialDiet": True},
                  {"age": 17}, {"confirmed": False}, {"allergies": ["không nhận diện"]}):
        PROFILE_SETTINGS[0] = flags
        r = requests.post(api, json=body, headers=headers, timeout=10)
        assert r.status_code == 422, (flags, r.text)
    PROFILE_SETTINGS.clear()
    for index, avoid in enumerate(TAGS):
        rows = post(catalog + "/api/v1/internal/dishes/candidates",
                    dict(query, teamRecipe=True, excludedMedicalTags=avoid))
        pool = rows if avoid else rows + nin
        counts = Counter(row["role"] for row in pool)
        missing = [label for role, minimum, label in (
            ("MAIN_STARCH", 1, "tinh bột"), ("PROTEIN_DISH", 2, "món đạm"),
            ("VEGGIE_DISH", 2, "món rau"), ("SNACK", 1, "bữa phụ")) if counts[role] < minimum]
        if not any(row["role"] == "COMPOSITE_DISH" and "BREAKFAST" in row["validMealSlots"] for row in pool):
            missing.append("món bữa sáng")
        auth = {"Authorization": f"Bearer {index}"}
        for days in (1, 7):
            request = body if days == 1 else dict(body, days=7, date="2032-06-03")
            r = requests.post(api, json=request, headers=auth, timeout=90)
            if missing:
                assert r.status_code == 422, r.text
                assert all(label in r.json()["message"] for label in missing), r.text
                history = requests.get(service + "/api/meal-plans", headers=auth, timeout=15)
                expected = ["2020-01-01"] if index == 0 else []
                assert history.status_code == 200 and [p["date"] for p in history.json()] == expected, history.text
            else:
                r.raise_for_status()
                assert len(r.json()) == days
                for plan in r.json():
                    assert all(int(item["dishId"]) in {d["dishId"] for d in pool} for item in plan["items"])
                    assert plan["target"] == 1600 and plan["planningMode"] == "COMBINED_TYPE2"
                    assert {item["meal"] for item in plan["items"]} == {"breakfast", "lunch", "dinner", "snack"}
                    assert abs(sum(item["nutrition"]["energyKcal"] for item in plan["items"]) - 1600) <= 160
        print("PASS profile", index, dict(counts), "missing groups", missing, flush=True)


if __name__ == "__main__":
    run()
