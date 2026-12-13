package com.menufood.userservice.entity;

public enum WeightPace {
    GRADUAL(10, 5, 300), MODERATE(15, 10, 400), STRONG(20, 15, 500);

    public final int lossPercent;
    public final int gainPercent;
    public final int limitKcal;

    WeightPace(int lossPercent, int gainPercent, int limitKcal) {
        this.lossPercent = lossPercent;
        this.gainPercent = gainPercent;
        this.limitKcal = limitKcal;
    }
}
