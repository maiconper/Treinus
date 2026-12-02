package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Exercício do plano para fazer em casa, prescrito pelo fisioterapeuta, com frequência diária.
 * Cada execução vira um {@link HomeExerciseLog}; a adesão ao plano é derivada desses registros.
 */
@Entity
@Table(name = "home_exercises")
@Getter
@Setter
@NoArgsConstructor
public class HomeExercise {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recovery_case_id", nullable = false)
    private RecoveryCase recoveryCase;

    @Column(name = "order_index", nullable = false)
    private Integer orderIndex;

    @Column(nullable = false, length = 150)
    private String name;

    private Integer sets;

    private Integer reps;

    @Column(name = "hold_seconds")
    private Integer holdSeconds;

    @Column(length = 60)
    private String load;

    @Column(length = 255)
    private String notes;

    /** Quantas vezes por dia o exercício deve ser feito (1–6). */
    @Column(name = "times_per_day", nullable = false)
    private Integer timesPerDay = 1;

    /** Removido do plano mas com execuções registradas: fica inativo para preservar a adesão. */
    @Column(nullable = false)
    private boolean active = true;

    @OneToMany(mappedBy = "homeExercise", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("performedOn ASC, createdAt ASC")
    private List<HomeExerciseLog> logs = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        createdAt = Instant.now();
    }
}
