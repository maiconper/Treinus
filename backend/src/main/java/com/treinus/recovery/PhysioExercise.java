package com.treinus.recovery;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

/**
 * Exercício feito numa sessão de fisioterapia. Nome livre (não usa o catálogo de
 * musculação): exercícios de reabilitação variam muito e vêm da prescrição do fisioterapeuta.
 */
@Entity
@Table(name = "physio_exercises")
@Getter
@Setter
@NoArgsConstructor
public class PhysioExercise {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "physio_session_id", nullable = false)
    private PhysioSession session;

    @Column(name = "order_index", nullable = false)
    private Integer orderIndex;

    @Column(nullable = false, length = 150)
    private String name;

    private Integer sets;

    private Integer reps;

    /** Tempo de sustentação (isometria/alongamento) por repetição, em segundos. */
    @Column(name = "hold_seconds")
    private Integer holdSeconds;

    /** Carga em texto livre: "Elástico vermelho", "Caneleira 2kg"... */
    @Column(length = 60)
    private String load;

    @Column(length = 255)
    private String notes;
}
