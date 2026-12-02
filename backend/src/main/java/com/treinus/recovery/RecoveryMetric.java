package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Medida funcional acompanhada ao longo da recuperação: amplitude de movimento (°), força (kg),
 * circunferência (cm), tempo de apoio (s)... Nome e unidade livres, como os exercícios de fisio.
 */
@Entity
@Table(name = "recovery_metrics")
@Getter
@Setter
@NoArgsConstructor
public class RecoveryMetric {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recovery_case_id", nullable = false)
    private RecoveryCase recoveryCase;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 20)
    private String unit;

    /** Meta opcional (ex.: 130° de flexão do joelho). */
    @Column(name = "target_value", precision = 8, scale = 2)
    private BigDecimal targetValue;

    /** false para medidas em que diminuir é melhorar (ex.: circunferência de um inchaço). */
    @Column(name = "higher_is_better", nullable = false)
    private boolean higherIsBetter = true;

    @OneToMany(mappedBy = "metric", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("measuredOn ASC, createdAt ASC")
    private List<RecoveryMeasurement> measurements = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        createdAt = Instant.now();
    }
}
