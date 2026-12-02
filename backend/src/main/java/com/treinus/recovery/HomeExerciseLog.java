package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Uma execução de um exercício do plano em casa. */
@Entity
@Table(name = "home_exercise_logs")
@Getter
@Setter
@NoArgsConstructor
public class HomeExerciseLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "home_exercise_id", nullable = false)
    private HomeExercise homeExercise;

    @Column(name = "performed_on", nullable = false)
    private LocalDate performedOn;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        createdAt = Instant.now();
    }
}
