package com.treinus.recovery.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Plano em casa completo, na ordem desejada. Exercícios ausentes da lista saem do plano. */
public record HomePlanRequest(
        @NotNull @Size(max = 30) List<@Valid HomeExerciseEntry> exercises
) {}
