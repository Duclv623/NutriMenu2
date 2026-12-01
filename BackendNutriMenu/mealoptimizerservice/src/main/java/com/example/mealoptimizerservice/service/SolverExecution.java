package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import java.util.concurrent.*;

final class SolverExecution {
    private SolverExecution() {}

    static CpSatMealOptimizationEngine.SolverExecutionResult run(CpSatMealOptimizationEngine engine,
            CpSatMealOptimizationEngine.SolverInputContext input, ThreadPoolTaskExecutor executor) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        var task = new FutureTask<>(() -> engine.solveOptimalMealPlan(input, deadline));
        try {
            executor.execute(task);
            return task.get(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable("Yêu cầu tính thực đơn bị ngắt.");
        } catch (TimeoutException e) {
            throw unavailable("Đã hết thời gian tính thực đơn.");
        } catch (RejectedExecutionException e) {
            throw unavailable("Bộ giải đang bận.");
        } catch (ExecutionException e) {
            if (e.getCause() instanceof CancellationException) throw unavailable("Đã hết thời gian tính thực đơn.");
            throw new IllegalStateException("Solver failed", e.getCause());
        } finally {
            task.cancel(true);
            executor.getThreadPoolExecutor().remove(task);
        }
    }

    private static OptimizerBusinessException unavailable(String message) {
        return new OptimizerBusinessException(HttpStatus.SERVICE_UNAVAILABLE, message);
    }
}
