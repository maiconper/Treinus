package com.treinus.recovery.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/** Item do plano em casa. id preenchido = exercício já existente (editar); nulo = novo. */
public record HomeExerciseEntry(
        UUID id,
        @NotBlank @Size(max = 150) String name,
        @Min(1) Integer sets,
        @Min(1) Integer reps,
        @Min(1) Integer holdSeconds,
        @Size(max = 60) String load,
        @Size(max = 255) String notes,
        @NotNull @Min(1) @Max(6) Integer timesPerDay
) {}
