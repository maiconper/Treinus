package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "physio_sessions")
@Getter
@Setter
@NoArgsConstructor
public class PhysioSession {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recovery_case_id", nullable = false)
    private RecoveryCase recoveryCase;

    @Column(name = "performed_on", nullable = false)
    private LocalDate performedOn;

    @Column(name = "duration_minutes")
    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PhysioLocation location;

    /** Escala de dor 0–10 antes da sessão. */
    @Column(name = "pain_before")
    private Integer painBefore;

    /** Escala de dor 0–10 depois da sessão. */
    @Column(name = "pain_after")
    private Integer painAfter;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "physio_session_modalities",
                     joinColumns = @JoinColumn(name = "physio_session_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "modality", length = 30)
    private Set<PhysioModality> modalities = EnumSet.noneOf(PhysioModality.class);

    @Column(columnDefinition = "TEXT")
    private String notes;

    @OneToMany(mappedBy = "session", cascade = CascadeType.ALL, orphanRemoval = true,
               fetch = FetchType.LAZY)
    @OrderBy("orderIndex ASC")
    private List<PhysioExercise> exercises = new ArrayList<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        createdAt = Instant.now();
    }
}
