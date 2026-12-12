package com.menufood.userservice.entity;

public enum WeightPace {
    GRADUAL(300), MODERATE(400), STRONG(500);

    public final int kcal;

    WeightPace(int kcal) {
        this.kcal = kcal;
    }
}
