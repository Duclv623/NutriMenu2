package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.entity.enums.EnergyBand;
import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.dto.request.GenerateMealPlanRequestDTO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

// Opt in only on a disposable local database. HTTP requests commit real transactions.
@EnabledIfEnvironmentVariable(named = "WEEKLY_HTTP_TEST", matches = "true")
@EnabledIfEnvironmentVariable(named = "WORKBOOK_CATALOG_TEST_URL", matches = "http://127[.]0[.]0[.]1:[0-9]+")
@EnabledIfEnvironmentVariable(named = "OPTIMIZER_TEST_DB_URL", matches = "jdbc:postgresql://127[.]0[.]0[.]1:[0-9]+/weekly_test[0-9_]*")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=${OPTIMIZER_TEST_DB_URL}", "server.address=127.0.0.1",
        "app.services.food-catalog-url=${WORKBOOK_CATALOG_TEST_URL}"})
class WeeklyHttpTest {
    @MockitoBean MealAccountClient accounts;
    @Autowired MealPlanRepository plans;
    @Value("${local.server.port}") int port;

    private final LocalDate start = LocalDate.of(2031, 1, 1);
    private final long base = ThreadLocalRandom.current().nextLong(1_000_000, 2_000_000_000);

    private void profile(long user, int target, Set<String> allergies, Set<String> exclusions) {
        var p = new MealAccountClient.Profile(32, "male", BigDecimal.valueOf(170), BigDecimal.valueOf(62),
                "light", "gain", allergies, exclusions, true, false, false, true,
                3L, new MealAccountClient.WeightEnergy(target));
        when(accounts.account("Bearer " + user)).thenReturn(new MealAccountClient.MealAccount(user, p, Map.of()));
    }

    private int generate(long user, LocalDate date, int days, Long pin, String scenario) {
        var client = RestClient.create("http://127.0.0.1:" + port);
        long begin = System.nanoTime();
        int status = client.post().uri("/api/meal-plans/generate").header("Authorization", "Bearer " + user)
                .body(new GenerateMealPlanRequestDTO(date, days, 3L, pin))
                .exchange((req, res) -> {
                    var body = res.getBody().readAllBytes();
                    if (res.getStatusCode().isError())
                        System.out.println("HTTP_ERROR " + scenario + " " + new String(body, java.nio.charset.StandardCharsets.UTF_8));
                    return res.getStatusCode().value();
                });
        System.out.printf("HTTP_WEEK %s %d %d %d%n", scenario, days, status, (System.nanoTime() - begin) / 1_000_000);
        return status;
    }

    private void validate(long user, int days) {
        var schedule = plans.findScheduleWithItems(user, start, start.plusDays(6));
        assertEquals(days, schedule.size());
        var dates = new HashSet<LocalDate>();
        var calendar = MealRepetitionPolicy.load(plans, user, start, 7);
        for (var plan : schedule) {
            assertTrue(dates.add(plan.getPlanDate()));
            assertEquals(user, plan.getUserId());
            assertEquals(0, plan.getMaxGiAllowed().compareTo(BigDecimal.valueOf(55)));
            assertEquals(EnergyBand.forKcal(plan.getTargetCaloriesKcal().intValueExact()).slots(),
                    plan.getItems().stream().map(i -> i.getMealSlot()).collect(java.util.stream.Collectors.toSet()));
            var delta = plan.getActualCaloriesKcal().subtract(plan.getTargetCaloriesKcal()).abs();
            assertTrue(delta.compareTo(plan.getTargetCaloriesKcal().multiply(new BigDecimal("0.03"))) <= 0);
            assertTrue(plan.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
            assertTrue(plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
            assertTrue(plan.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
            for (var item : plan.getItems())
                assertFalse(calendar.around(plan.getPlanDate()).ids().contains(item.getDishId()));
        }
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "weekly.httpBenchmark", matches = "true")
    void httpMatrix() {
        int cases = 0;
        boolean observe = Boolean.getBoolean("weekly.observe");
        var failures = new ArrayList<String>();
        for (int run = 0; run <= Integer.getInteger("weekly.runs", 5); run++) {
            for (int target : run == 0 ? new int[]{2306} : new int[]{1400, 1800, 2000, 2306, 2600, 2800, 3500}) {
                long user = base + cases++;
                profile(user, target, Set.of(), Set.of());
                var name = "matrix-" + run + "-" + target;
                if (observe) System.out.println("HTTP_BEGIN " + name);
                int status = generate(user, start, 7, null, name);
                if (status != 200) failures.add(name);
                if (observe) {
                    int saved = plans.findScheduleWithItems(user, start, start.plusDays(6)).size();
                    try {
                        validate(user, status == 200 ? 7 : 0);
                        System.out.printf("HTTP_CHECK %s %d OK%n", name, saved);
                    } catch (AssertionError error) {
                        System.out.printf("HTTP_CHECK %s %d INVALID%n", name, saved);
                        System.out.println("HTTP_INVALID " + name + " " + error.getMessage());
                    }
                } else {
                    validate(user, status == 200 ? 7 : 0);
                }
            }
        }
        if (!observe) assertTrue(failures.isEmpty(), failures.toString());
    }

    @Test void serializedWritesAndConcurrentWeeks() throws Exception {
        profile(base, 2306, Set.of(), Set.of());
        try (var pool = Executors.newFixedThreadPool(4)) {
            var locked = new ArrayList<Future<Integer>>();
            for (int i = 0; i < 2; i++)
                locked.add(pool.submit(() -> generate(base, start, 7, null, "same-account")));
            assertEquals(Set.of(200, 409), Set.of(locked.get(0).get(45, TimeUnit.SECONDS), locked.get(1).get(45, TimeUnit.SECONDS)));
            validate(base, 7);
            for (int count : List.of(1, 2, 4)) {
                var jobs = new LinkedHashMap<Long, Future<Integer>>();
                for (int i = 0; i < count; i++) {
                    long user = base + count * 10 + i;
                    profile(user, 2306, Set.of(), Set.of());
                }
                for (int i = 0; i < count; i++) {
                    long user = base + count * 10 + i;
                    jobs.put(user, pool.submit(() -> generate(user, start, 7, null, "load-" + count)));
                }
                for (var entry : jobs.entrySet()) {
                    int status = entry.getValue().get(40, TimeUnit.SECONDS);
                    assertTrue(status == 200 || status == 503);
                    validate(entry.getKey(), status == 200 ? 7 : 0);
                    if (count == 1) assertEquals(200, status);
                }
            }
        }
    }

    @Test void savedCalendarAndPinnedDish() {
        profile(base, 2306, Set.of(), Set.of());
        assertEquals(200, generate(base, start.minusDays(2), 1, null, "past"));
        assertEquals(200, generate(base, start.plusDays(7), 1, null, "future"));
        var past = plans.findScheduleWithItems(base, start.minusDays(2), start.minusDays(2)).getFirst();
        var blocked = past.getItems().stream().filter(i -> MealRepetitionPolicy.restricted(i.getDishRole()))
                .findFirst().orElseThrow().getDishId();
        assertEquals(422, generate(base, start, 7, blocked, "blocked"));
        validate(base, 0);
        var pin = past.getItems().stream().filter(i -> !MealRepetitionPolicy.restricted(i.getDishRole()))
                .findFirst().orElseThrow().getDishId();
        assertEquals(200, generate(base, start, 7, pin, "pinned"));
        validate(base, 7);
        assertTrue(plans.findScheduleWithItems(base, start, start).getFirst().getItems().stream()
                .anyMatch(i -> i.getDishId().equals(pin)));
    }

    @Test void allergyAndExcludedFood() throws Exception {
        // Only the external Catalog's identity lookup is stubbed here, on the loopback test port.
        var identity = com.sun.net.httpserver.HttpServer.create(
                new java.net.InetSocketAddress("127.0.0.1", Integer.getInteger("weekly.identityPort", 58139)), 0);
        identity.createContext("/api/internal/identity", exchange -> {
            try (exchange) {
                if (!("Bearer " + base).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                    exchange.sendResponseHeaders(401, -1);
                    return;
                }
                var body = ("{\"serviceUserId\":" + base + "}").getBytes(java.nio.charset.StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
        });
        identity.start();
        try {
            profile(base, 1800, Set.of("Trứng"), Set.of("thịt bò"));
            assertEquals(200, generate(base, start, 7, null, "filtered"));
            validate(base, 7);
        } finally {
            identity.stop(0);
        }
    }
}
