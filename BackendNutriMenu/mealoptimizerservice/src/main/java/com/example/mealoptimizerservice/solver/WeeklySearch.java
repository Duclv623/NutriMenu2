package com.example.mealoptimizerservice.solver;

import com.example.mealoptimizerservice.config.WeeklySettings;
import com.google.ortools.sat.*;

import java.util.concurrent.CancellationException;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** One instance per day. Timer threads only inspect data captured in the native callback. */
public final class WeeklySearch {
    private final WeeklySettings settings;
    private CpSolver active;
    private boolean cancelled;
    private boolean stopped;
    private boolean earlyWindow;
    private boolean normalExpired;
    private boolean good;
    private long firstMs = -1;
    private String reason = "solver";

    public WeeklySearch(WeeklySettings settings) { this.settings = settings; }
    int searchMs() { return settings.searchMs(); }
    public synchronized long firstMs() { return firstMs; }
    public synchronized String reason() { return reason; }

    public synchronized void cancel() {
        cancelled = true;
        if (active != null) active.stopSearch();
    }

    synchronized void incumbent(long elapsedMs, long energy, long target, long earlyStopMisses) {
        if (firstMs < 0) firstMs = elapsedMs;
        good = Math.abs(energy - target) * 100 <= target && earlyStopMisses == 0;
        checkStop();
    }

    synchronized void timer(boolean normal) {
        if (normal) normalExpired = true;
        else earlyWindow = true;
        checkStop();
    }

    private void checkStop() {
        if (stopped || firstMs < 0 || cancelled || active == null) return;
        if (normalExpired || (earlyWindow && good)) {
            stopped = true;
            reason = normalExpired ? "normal" : "early";
            active.stopSearch();
        }
    }

    private CompletableFuture<Void> alarm(int delayMs, boolean normal) {
        var alarm = new CompletableFuture<Void>();
        alarm.thenRun(() -> timer(normal));
        return alarm.completeOnTimeout(null, delayMs, TimeUnit.MILLISECONDS);
    }

    CpSolverStatus solve(CpSolver solver, CpModel model, LinearArgument energy, long target, LinearArgument earlyStopMisses) {
        synchronized (this) {
            if (cancelled || Thread.currentThread().isInterrupted()) throw new CancellationException();
            active = solver;
        }
        var callback = new CpSolverSolutionCallback() {
            @Override public void onSolutionCallback() {
                incumbent(Math.round(wallTime() * 1000), value(energy), target, value(earlyStopMisses));
            }
        };
        var normal = alarm(settings.normalMs(), true);
        var early = settings.strategy() == WeeklySettings.Strategy.PARALLEL_EARLY_STOP
                ? alarm(settings.earlyMs(), false) : null;
        try {
            return solver.solve(model, callback);
        } finally {
            synchronized (this) { active = null; }
            normal.cancel(false);
            if (early != null) early.cancel(false);
            callback.delete();
        }
    }
}
