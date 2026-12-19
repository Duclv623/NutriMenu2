package com.menufood.userservice.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class UserProfile {
    @Id
    @Column(name = "account_id")
    private UUID userId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(name = "account_id")
    private User user;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Gender gender;

    @Column(nullable = false, precision = 5, scale = 2)
    private BigDecimal height;

    @Column(nullable = false, precision = 5, scale = 2)
    private BigDecimal weight;

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_level", nullable = false, length = 20)
    private ActivityLevel activityLevel;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private WeightGoal goal;

    @Enumerated(EnumType.STRING)
    @Column(name = "weight_pace", nullable = false, length = 12)
    private WeightPace weightPace = WeightPace.MODERATE;

    @Enumerated(EnumType.STRING)
    @Column(name = "energy_formula", nullable = false, length = 16)
    private EnergyFormula energyFormula = EnergyFormula.PERCENT_V2;

    @Column(name = "unintentional_weight_loss")
    private Boolean unintentionalWeightLoss;

    @Column(name = "gain_review_confirmed", nullable = false)
    private boolean gainReviewConfirmed;

    @Column(name = "energy_review_started_on")
    private LocalDate energyReviewStartedOn;

    @Column(name = "target_weight", precision = 5, scale = 2)
    private BigDecimal targetWeight;

    @Column(nullable = false)
    private boolean confirmed;

    @Column(nullable = false)
    private boolean pregnant;

    @Column(name = "special_diet", nullable = false)
    private boolean specialDiet;

    @Column(name = "stable_type2_only", nullable = false)
    private boolean stableType2Only;

    @Version
    @Column(nullable = false)
    private Long version;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false, columnDefinition = "varchar(100)[]")
    private Set<String> allergies = new LinkedHashSet<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "restricted_ingredients", nullable = false, columnDefinition = "varchar(100)[]")
    private Set<String> restrictedIngredients = new LinkedHashSet<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false, columnDefinition = "varchar(100)[]")
    private Set<String> preferences = new LinkedHashSet<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
