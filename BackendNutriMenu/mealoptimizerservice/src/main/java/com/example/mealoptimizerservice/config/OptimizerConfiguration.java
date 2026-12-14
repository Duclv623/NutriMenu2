package com.example.mealoptimizerservice.config;

import com.example.mealoptimizerservice.entity.MealSlotTemplate;
import com.example.mealoptimizerservice.entity.SolverWeightProfile;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.dao.repository.MealSlotTemplateRepository;
import com.example.mealoptimizerservice.dao.repository.SolverWeightProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import org.springframework.beans.factory.annotation.Value;

@Configuration
@EnableConfigurationProperties(WeeklySettings.class)
@RequiredArgsConstructor
public class OptimizerConfiguration {
    @Bean
    CommandLineRunner allowMissingReferenceNutrients(org.springframework.jdbc.core.JdbcTemplate jdbc) {
        return args -> {
            var columns=java.util.Map.of("meal_plan_items", java.util.Set.of("snapshot_fiber_g","snapshot_gl","snapshot_sodium_mg","snapshot_cholesterol_mg"),
                    "meal_plans", java.util.Set.of("actual_fiber_g","actual_total_gl","actual_sodium_mg","actual_cholesterol_mg"));
            for (var entry : columns.entrySet()) {
                var required=jdbc.queryForList("SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=? AND is_nullable='NO'",String.class,entry.getKey());
                for (String col : entry.getValue()) if (required.contains(col))
                    jdbc.execute("ALTER TABLE "+entry.getKey()+" ALTER COLUMN "+col+" DROP NOT NULL");
            }
        };
    }


    private final SolverWeightProfileRepository profileRepo;
    private final MealSlotTemplateRepository templateRepo;

    /**
     * BULKHEAD PATTERN CHO CP-SAT:
     * Cô lập số luồng giải C++ OR-Tools để không bao giờ làm nghẽn luồng HTTP của Tomcat.
     */
    @Bean(name = "cpSatSolverBulkheadExecutor")
    public ThreadPoolTaskExecutor cpSatSolverBulkheadExecutor(
            @Value("${app.cpsat.bulkhead.core-pool-size}") int core,
            @Value("${app.cpsat.bulkhead.max-pool-size}") int max,
            @Value("${app.cpsat.bulkhead.queue-capacity}") int capacity) {
        // The standard executor only grows above core once all 30 queue slots fill.
        // Use available workers first, otherwise several weeks can time out in the queue.
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor() {
            @Override protected BlockingQueue<Runnable> createQueue(int size) {
                if (size <= 0) return super.createQueue(size);
                return new LinkedBlockingQueue<>(size) {
                    @Override public boolean offer(Runnable job) {
                        var pool = getThreadPoolExecutor();
                        int workers = pool.getPoolSize();
                        if (workers < pool.getMaximumPoolSize() && pool.getActiveCount() + size() >= workers)
                            return false; // ThreadPoolExecutor starts a non-core worker.
                        return super.offer(job);
                    }
                };
            }

            // Avoid racing submissions for the last spare worker. Never hold this during solve.
            @Override public synchronized void execute(Runnable job) { super.execute(job); }
        };
        executor.setCorePoolSize(core);
        executor.setMaxPoolSize(max);
        executor.setQueueCapacity(capacity);
        executor.setThreadNamePrefix("cpsat-worker-");
        return executor;
    }

    @Bean
    public CommandLineRunner seedOptimizerDefaults() {
        return args -> {
            if (profileRepo.count() == 0) {
                profileRepo.saveAll(List.of(
                        SolverWeightProfile.builder()
                                .code("STRICT_GLYCEMIC")
                                .nameVi("Kiểm soát Đường huyết Nghiêm ngặt (Mặc định)")
                                .weightCarbDeviation(60L)
                                .weightGlycemicLoad(35L)
                                .weightCalorieDeviation(10L)
                                .weightProteinFatDeviation(8L)
                                .weightFiberBonus(18L)
                                .weightPreferenceBonus(12L)
                                .maxTimeSeconds(1.5)
                                .numSearchWorkers(2)
                                .isDefault(true)
                                .build(),
                        SolverWeightProfile.builder()
                                .code("WEIGHT_LOSS_DIABETIC")
                                .nameVi("Kiểm soát Cân nặng & Đường huyết")
                                .weightCarbDeviation(45L)
                                .weightGlycemicLoad(25L)
                                .weightCalorieDeviation(30L)
                                .weightProteinFatDeviation(15L)
                                .weightFiberBonus(20L)
                                .weightPreferenceBonus(10L)
                                .maxTimeSeconds(1.5)
                                .numSearchWorkers(2)
                                .isDefault(false)
                                .build()
                ));
            }

            if (templateRepo.count() == 0) {
                // Phân bổ chuẩn theo phác đồ: Sáng 30%, Trưa 30%, Tối 30%, Phụ 10%
                templateRepo.saveAll(List.of(
                        MealSlotTemplate.builder()
                                .templateCode("STANDARD_4_MEALS")
                                .mealSlot(MealSlot.BREAKFAST)
                                .calorieRatioPct(new BigDecimal("30.0"))
                                .minNetCarbG(new BigDecimal("30.0"))
                                .maxNetCarbG(new BigDecimal("68.0"))
                                .maxGl(new BigDecimal("24.0"))
                                .allowCompositeDish(true)
                                .build(),
                        MealSlotTemplate.builder()
                                .templateCode("STANDARD_4_MEALS")
                                .mealSlot(MealSlot.LUNCH)
                                .calorieRatioPct(new BigDecimal("30.0"))
                                .minNetCarbG(new BigDecimal("30.0"))
                                .maxNetCarbG(new BigDecimal("68.0"))
                                .maxGl(new BigDecimal("24.0"))
                                .allowCompositeDish(false)
                                .reqMainStarch(1).reqProteinDish(1).reqVeggieDish(1).reqSoup(1).reqSnack(0)
                                .build(),
                        MealSlotTemplate.builder()
                                .templateCode("STANDARD_4_MEALS")
                                .mealSlot(MealSlot.SNACK)
                                .calorieRatioPct(new BigDecimal("10.0"))
                                .minNetCarbG(new BigDecimal("8.0"))
                                .maxNetCarbG(new BigDecimal("25.0"))
                                .maxGl(new BigDecimal("8.0"))
                                .allowCompositeDish(false)
                                .reqMainStarch(0).reqProteinDish(0).reqVeggieDish(0).reqSoup(0).reqSnack(1)
                                .build(),
                        MealSlotTemplate.builder()
                                .templateCode("STANDARD_4_MEALS")
                                .mealSlot(MealSlot.DINNER)
                                .calorieRatioPct(new BigDecimal("30.0"))
                                .minNetCarbG(new BigDecimal("30.0"))
                                .maxNetCarbG(new BigDecimal("68.0"))
                                .maxGl(new BigDecimal("24.0"))
                                .allowCompositeDish(false)
                                .reqMainStarch(1).reqProteinDish(1).reqVeggieDish(1).reqSoup(1).reqSnack(0)
                                .build()
                ));
            }
        };
    }
}
