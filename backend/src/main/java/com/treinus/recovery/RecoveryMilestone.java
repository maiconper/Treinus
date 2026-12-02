package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Marco funcional da recuperação ("Andar sem muletas", "Voltar a correr"). */
@Entity
@Table(name = "recovery_milestones")
@Getter
@Setter
@NoArgsConstructor
public class RecoveryMilestone {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recovery_case_id", nullable = false)
    private RecoveryCase recoveryCase;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(name = "order_index", nullable = false)
    private Integer orderIndex;

    /** Data em que o marco foi alcançado; null = ainda pendente. */
    @Column(name = "achieved_on")
    private LocalDate achievedOn;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        createdAt = Instant.now();
    }
}
