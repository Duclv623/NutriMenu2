"""Exercise packaged services and two private test databases on localhost. Requires psycopg and requests."""

import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from collections import Counter
from datetime import date, timedelta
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
                    "confirmed": True,
                    "version": 1,
                    "allergies": PROFILES[index],
                    "excludedFoods": [],
                    "pregnant": False,
                    "specialDiet": False,
                },
                "previousPlans": {},
            }
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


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

        def ready(index, previous_time=None):
            for _ in range(120):
                if processes[-1 if index == 1 else 0].poll() is not None:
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
                            stamp = db.execute(
                                "select max(updated_at) from dishes where source='NHOM_RECIPE'"
                            ).fetchone()[0]
                            nin, qa = (
                                db.execute("""select count(*) filter(where nutrition_basis='NIN_SOURCE_PORTION'),
                                count(*) filter(where code like 'QA_%') from dishes""").fetchone()
                            )
                            if (
                                nin == 1023
                                and qa >= 99
                                and stamp
                                and (previous_time is None or stamp > previous_time)
                            ):
                                return
                except (requests.RequestException, psycopg.Error):
                    pass
                time.sleep(1)
            raise TimeoutError(str(logs))

        ready(0)
        ready(1)
        with psycopg.connect(**admin, dbname=databases[0], autocommit=True) as db:
            rows = db.execute(
                "select id,code from dishes where source='NHOM_RECIPE'"
            ).fetchall()
            identities = dict(rows)
            source = json.loads(
                (
                    BACKEND
                    / "foodcatalogservice/src/main/resources/catalog/team-recipes.json"
                ).read_text("utf8")
            )
            parts = {r["code"]: r for r in source["ingredients"]}
            authored = {r["code"]: r for r in source["dishes"]}
            assert len(identities) == len(authored)
            stored = db.execute("""select code, estimated_gi, glycemic_load, nutrition_quality_json
                from dishes where source='NHOM_RECIPE'""").fetchall()
            for code, gi, gl, quality in stored:
                recipe = authored[code]
                ref = recipe["giReference"]
                if ref is None:
                    assert gi is None and gl is None, code
                else:
                    assert gi == ref["gi"] and float(gl) == recipe["gl"], code
                    evidence = json.loads(quality)["glycemicEvidence"]["reference"]
                    assert evidence == ref, code
            # Recheck persistence after a second import, including junction and tag counts.
            counts = lambda: (
                db.execute("""select (select count(*) from ingredients where component_source is not null),
                    (select count(*) from dish_ingredients di join dishes d on d.id=di.dish_id where d.source='NHOM_RECIPE'),
                    (select count(*) from ingredient_allergens a join ingredients i on a.ingredient_id=i.id where i.component_source is not null)""").fetchone()
            )
            before = counts()
            stamp = db.execute(
                "select max(updated_at) from dishes where source='NHOM_RECIPE'"
            ).fetchone()[0]
            proc = processes[0]
            proc.terminate()
            proc.wait(timeout=20)
            processes[0] = start(0)
            ready(0, stamp)
            after = counts()
            assert before == after, (before, after)
            assert (
                dict(
                    db.execute(
                        "select id,code from dishes where source='NHOM_RECIPE'"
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
        old = post(url, q)
        general = post(url, dict(q, type2Reference=False))
        assert (
            len(old) == 144
            and len(general) == 920
            and not any(x["dishId"] in identities for x in old + general)
        ), (len(old), len(general))
        print("NIN pools", len(old), len(general), "import", before, flush=True)
        sys.path.insert(0, str(BACKEND.parent / "ai-service"))
        from rag_app.meal_models import MealSnapshot

        for tag in sorted(set().union(*(p["tags"] for p in source["ingredients"]))):
            listed = post(url, dict(q, teamRecipe=True, excludedMedicalTags=[tag]))
            expected = {
                r["code"]
                for r in source["dishes"]
                if tag not in r["tags"]
                and (r["giReference"] or float(r["availableExact"]) <= 9)
            }
            assert {identities[i["dishId"]] for i in listed} == expected
        if "--tabs" in sys.argv:
            check_tabs(post, ports, q, old, authored, parts)
            return
        for idx, avoid in enumerate(TAGS):
            pool = post(url, dict(q, teamRecipe=True, excludedMedicalTags=avoid))
            allowed = {str(x["dishId"]): x for x in pool}
            for kcal in (1400, 1600):
                energies = []
                distinct = set()
                for day in range(7):
                    body = {
                        "date": str(
                            date(2032, 3, 1)
                            + timedelta(days=day + (0 if kcal == 1400 else 7))
                        ),
                        "target": kcal,
                        "snacks": True,
                        "maxMinutes": 0,
                        "excludeRepeat": False,
                        "profileVersion": 1,
                        "planningMode": "TEAM_TYPE2_REFERENCE",
                        "mainMealGlucidLimitG": 60,
                        "snackGlucidLimitG": 20,
                    }
                    plan = post(
                        f"http://127.0.0.1:{ports[1]}/api/meal-plans/generate",
                        body,
                        idx,
                    )
                    assert plan["planningMode"] == "TEAM_TYPE2_REFERENCE" and plan[
                        "solverStatus"
                    ] in ("FEASIBLE", "OPTIMAL")
                    slots = Counter()
                    energy = 0
                    for item in plan["items"]:
                        key = item["dishId"]
                        assert key in allowed
                        dish = authored[identities[int(key)]]
                        assert all(
                            set(avoid).isdisjoint(parts[l["code"]]["tags"])
                            for l in dish["lines"]
                        )
                        serving = item["servingMultiplier"]
                        if dish["giReference"] is None:
                            assert float(dish["availableExact"]) * serving <= 9
                        slots[item["meal"]] += float(dish["availableExact"]) * serving
                        energy += item["nutrition"]["energyKcal"]
                        distinct.add(key)
                    assert set(slots) == {"breakfast", "lunch", "dinner", "snack"}
                    assert all(
                        v <= (20 if slot == "snack" else 60) + 1e-8
                        for slot, v in slots.items()
                    )
                    assert abs(energy - kcal) <= kcal * 0.10
                    energies.append(round(energy, 1))
                    if day == 0:
                        context = requests.get(
                            f"http://127.0.0.1:{ports[1]}/api/internal/me/meal-context",
                            params={"planId": plan["id"]},
                            headers={"Authorization": "Bearer " + str(idx)},
                            timeout=25,
                        )
                        context.raise_for_status()
                        snapshot = MealSnapshot.model_validate(context.json())
                        assert snapshot.plan.planning_mode == "TEAM_TYPE2_REFERENCE"
                print(
                    json.dumps(
                        {
                            "profile": "+".join(avoid) or "NONE",
                            "target": kcal,
                            "eligible": len(pool),
                            "days": len(energies),
                            "minKcal": min(energies),
                            "maxKcal": max(energies),
                            "uniqueDishes": len(distinct),
                        }
                    ),
                    flush=True,
                )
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


def check_tabs(post, ports, q, nin, recipes, ingredients):
    from rag_app.meal_models import MealSnapshot

    catalog = f"http://127.0.0.1:{ports[0]}/api/v1/internal/dishes/candidates"
    service = f"http://127.0.0.1:{ports[1]}"
    api = service + "/api/meal-plans/tools/users/me/meal-plans/"
    all_team = post(catalog, dict(q, teamRecipe=True))
    approved = json.loads((BACKEND / "foodcatalogservice/src/main/resources/catalog/approved-dishes.json").read_text("utf8"))
    assert {row["code"] for row in nin + all_team} == set(approved["type2"])
    response = requests.get(f"http://127.0.0.1:{ports[0]}/api/foods",
                            headers={"Authorization": "Bearer 0"}, timeout=30)
    response.raise_for_status()
    library = response.json()
    for usage, expected_names in [("type2", 251), ("lookup", 75)]:
        rows = [row for row in library if row["catalogUse"] == usage]
        assert {row["code"] for row in rows} == set(approved[usage])
        assert len({" ".join(row["nameVi"].casefold().split()) for row in rows}) == expected_names
        print("PASS library", usage, len(rows), "codes,", expected_names, "names", flush=True)
    reserved = [row for row in library if row["catalogUse"] == "reserve" and row["code"].startswith(("NIN_BULK_", "NHOM_"))]
    assert len(reserved) == 792
    for row in (reserved[0], next(row for row in library if row["catalogUse"] == "lookup")):
        detail = requests.get(f"http://127.0.0.1:{ports[0]}/api/foods/{row['id']}",
                              headers={"Authorization": "Bearer 0"}, timeout=10)
        detail.raise_for_status()
        assert detail.json()["code"] == row["code"] and detail.json()["catalogUse"] == row["catalogUse"]
    for index, avoid in enumerate(TAGS):
        team = post(catalog, dict(q, teamRecipe=True, excludedMedicalTags=avoid))
        allowed = {d["dishId"]: d for d in (team if avoid else team + nin)}
        print("Profile", index, "eligible codes", len(allowed), flush=True)
        sources = Counter()
        for path, body in [
            ("generate-daily", {"planDate": "2032-06-01", "targetCaloriesKcal": 1400}),
            ("generate-from-profile", {"planDate": "2032-06-02"}),
            ("generate-weekly", {"startDate": "2032-06-03", "dailyTargetTemplate": {"targetCaloriesKcal": 1600}}),
        ]:
            response = post(api + path + "?profileVersion=1", body, index)
            if path == "generate-from-profile":
                assert response["computedClinicalTargets"]["targetCaloriesKcal"] == 1613
                response = response["optimalMealPlan"]
            days = response if isinstance(response, list) else [response]
            assert len(days) == (7 if path == "generate-weekly" else 1)
            for offset, plan in enumerate(days):
                expected_date = date.fromisoformat(body.get("planDate", body.get("startDate"))) + timedelta(days=offset)
                assert plan["planDate"] == str(expected_date) and plan["sourceProfileVersion"] == 1
                assert plan["combinedType2"] and plan["solverStatus"] in ("FEASIBLE", "OPTIMAL")
                slots = plan["mealsBySlot"]
                assert set(slots) == {"BREAKFAST", "LUNCH", "DINNER", "AFTERNOON_SNACK"}
                assert abs(plan["actualCaloriesKcal"] - plan["targetCaloriesKcal"]) <= .1 * plan["targetCaloriesKcal"]
                day_screening_gl = 0
                for slot, items in slots.items():
                    carbs = 0
                    screening_gl = 0
                    for item in items:
                        d = allowed[item["dishId"]]
                        code = d["code"]
                        assert d.get("referenceGi") is None or d["referenceGi"] <= 50
                        if code in recipes:
                            recipe = recipes[code]
                            assert all(set(avoid).isdisjoint(ingredients[line["code"]]["tags"]) for line in recipe["lines"])
                            if not recipe["giReference"]:
                                assert float(recipe["availableExact"]) * item["servingMultiplier"] <= 9
                            sources["NHOM_RECIPE"] += 1
                        else:
                            assert not avoid and code.startswith("NIN_")
                            sources["NIN"] += 1
                        carbs += d["sourceGlucidX100"] / 100 * item["servingMultiplier"]
                        allowance = d.get("referenceGlX100")
                        if allowance is None:
                            allowance = d["sourceGlucidX100"]
                        screening_gl += allowance / 100 * item["servingMultiplier"]
                    assert (8 <= carbs <= 25) if slot == "AFTERNOON_SNACK" else (30 <= carbs <= 68)
                    assert screening_gl <= (8 if slot == "AFTERNOON_SNACK" else 24) + 1e-8
                    day_screening_gl += screening_gl
                assert day_screening_gl <= 80 + 1e-8
                if offset == 0:
                    r = requests.get(service + "/api/internal/me/meal-context", params={"planId": plan["planId"]},
                                     headers={"Authorization": f"Bearer {index}"}, timeout=20)
                    r.raise_for_status()
                    snapshot = MealSnapshot.model_validate(r.json()).plan
                    assert snapshot.planning_mode == "COMBINED_TYPE2"
                    for item in snapshot.items:
                        is_team = allowed[int(item.recipe_id)]["code"] in recipes
                        assert item.nutrition_basis == ("raw_ingredients_estimate" if is_team else "as_consumed")
                if path == "generate-daily":
                    check_swap(service, plan, index, allowed, all_team, avoid, nin)
            print("PASS tabs", index, path, len(days), dict(sources), flush=True)
        assert set(sources) == ({"NHOM_RECIPE"} if avoid else {"NIN", "NHOM_RECIPE"})
    # An unknown saved allergy must fail before solving or persisting.
    PROFILES.append(["không nhận diện"])
    r = requests.post(api + "generate-daily?profileVersion=1", json={"planDate": "2032-06-01"},
                      headers={"Authorization": f"Bearer {len(PROFILES)-1}"}, timeout=10)
    assert r.status_code == 422, r.text


def check_swap(service, plan, index, allowed, all_team, avoid, nin):
    headers = {"Authorization": f"Bearer {index}"}
    base = service + "/api/meal-plans/" + str(plan["planId"]) + "/swap"
    items = [i for rows in plan["mealsBySlot"].values() for i in rows]
    item = next(i for i in items if i["dishRole"] == "PROTEIN_DISH")
    used = {i["dishId"] for i in items}
    body = {"profileVersion": 1, "baseVersion": plan["version"] + 1, "itemId": str(item["itemId"]),
            "servingMultiplier": item["servingMultiplier"]}
    if avoid:
        blocked = [d for d in all_team if d["role"] == item["dishRole"] and d["dishId"] not in allowed]
        for dish in [next(d for d in nin if d["role"] == item["dishRole"]), *blocked[:1]]:
            r = requests.post(base + "-preview", headers=headers, json=dict(body, dishId=str(dish["dishId"])), timeout=20)
            assert r.status_code == 422, (r.status_code, r.text)
    candidates = sorted((d for d in allowed.values() if d["role"] == item["dishRole"] and d["dishId"] not in used),
                        key=lambda d: abs(d["caloriesX10"] - allowed[item["dishId"]]["caloriesX10"]))
    for dish in candidates:
        change = dict(body, dishId=str(dish["dishId"]))
        r = requests.post(base + "-preview", headers=headers, json=change, timeout=20)
        if r.status_code == 422:
            continue
        r.raise_for_status()
        preview = r.json()
        assert preview["validationPassed"] and preview["planningMode"] == "COMBINED_TYPE2"
        r = requests.post(base, headers=headers, json=dict(change, previewSignature=preview["changeSignature"]), timeout=20)
        r.raise_for_status()
        result = r.json()
        assert result["version"] == body["baseVersion"] + 1 and result["validationPassed"]
        assert next(i["dishId"] for i in result["items"] if i["id"] == str(item["itemId"])) == change["dishId"]
        return
    raise AssertionError(("no feasible swap", index, item["dishCode"]))


if __name__ == "__main__":
    run()
